// Real runs (Run.job): the pure state functions, and the mock store following a
// fake back-end job from start to the real result.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NewRunRequest } from '../api/types';
import type { JobStatus } from '../lib/realJobs';
import { parseRealRun, type RealRun } from '../lib/realRun';
import { DEFAULT_OPTIONS } from '../sim/catalog';
import { createMockApi, type JobClient } from '../sim/mockStore';
import { addJobRun, applyJobStatus, attachJob, completeJobRun, fimboxLog, runsForReal } from '../sim/realJob';
import { addRealRun, seedState } from '../sim/seed';
import { step } from '../sim/engine';

const NOW = Date.parse('2026-12-17T12:00:00Z');

function real(): RealRun {
  return parseRealRun({
    name: 'Test River', state: 'NC', huc8: '03020202', bbox: [-78, 35.2, -77.9, 35.3],
    outline: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-78, 35.2] } }] },
    streams: { type: 'FeatureCollection', features: [] },
    flood: { image: 'depth.png', coordinates: [[-78, 35.3], [-77.9, 35.3], [-77.9, 35.2], [-78, 35.2]] },
    stats: { floodedKm2: 7.1, maxDepthM: 9.4, peakFlowCms: 1888.8 },
    flow: { reach: '11239447', peakTime: '2016-10-11T01:00', points: [{ t: 0, q: 1 }] },
    downloads: { extent: 'extent.tif', depth: 'depth.tif' }, fimboxVersion: '0.1.14',
  }, '/api/real-runs/abc/files/');
}

function req(over: Partial<NewRunRequest> = {}): NewRunRequest {
  return { huc8: '03020202', source: 'nwm_retro', datetime: '2016-10-09T12:00', options: DEFAULT_OPTIONS, ...over };
}

function status(over: Partial<JobStatus>): JobStatus {
  return { id: 'job1', state: 'running', stages: {}, window: { start: '2016-10-06', end: '2016-10-12' }, log: [], ...over };
}

const withRealArea = () => addRealRun(seedState(NOW), real(), NOW);

describe('runsForReal', () => {
  it('sends only default-build NWM Retrospective runs on a built area to FIMbox', () => {
    const area = { realRuns: true };
    expect(runsForReal(area, req())).toBe(true);
    expect(runsForReal(area, req({ source: 'usgs' }))).toBe(false);
    expect(runsForReal(area, req({ privateBuild: true }))).toBe(false);
    expect(runsForReal({}, req())).toBe(false);
  });
});

describe('real run state', () => {
  it('starts with the area build skipped and the event stages pending', () => {
    const [state, run] = addJobRun(withRealArea(), req(), NOW);
    expect(run.status).toBe('queued');
    expect(run.stages.map((s) => s.state)).toEqual(['skipped', 'skipped', 'pending', 'pending']);
    expect(state.runs[0]).toBe(run);
    expect(state.nextId).toBe(run.id + 1);
  });

  it('is left alone by the simulation engine', () => {
    const [first, run] = addJobRun(withRealArea(), req(), NOW);
    let state = first;
    state = attachJob(state, run.id, 'job1', NOW);
    state = applyJobStatus(state, run.id, status({ stages: { streamflow: { state: 'running', startedAt: NOW } } }), NOW);
    const later = step(state, NOW + 10 * 60_000);
    expect(later.runs.find((r) => r.id === run.id)).toEqual(state.runs.find((r) => r.id === run.id));
  });

  it('mirrors stages, FIMbox log lines and failures from the job status', () => {
    const [first, run] = addJobRun(withRealArea(), req(), NOW);
    let state = first;
    state = attachJob(state, run.id, 'job1', NOW);
    state = applyJobStatus(state, run.id, status({
      state: 'failed', error: 'HTTP 503 from the NWM bucket',
      stages: { streamflow: { state: 'running', startedAt: NOW } },
      log: ['11:56:01 [INFO] Retrospective streamflow started'],
    }), NOW);
    const after = state.runs.find((r) => r.id === run.id)!;
    expect(after.status).toBe('failed');
    expect(after.error).toMatch(/HTTP 503/);
    expect(after.stages.find((s) => s.key === 'streamflow')!.state).toBe('failed');
    expect(after.log.at(-1)).toMatchObject({ text: 'FIMbox: [INFO] Retrospective streamflow started', source: 'fimbox' });
  });

  it('replaces, rather than repeats, FIMbox log lines on every report', () => {
    const [first, run] = addJobRun(withRealArea(), req(), NOW);
    let state = first;
    for (let i = 0; i < 3; i++) state = applyJobStatus(state, run.id, status({ log: ['12:00:00 a', '12:00:01 b'] }), NOW);
    expect(state.runs.find((r) => r.id === run.id)!.log.filter((l) => l.source === 'fimbox')).toHaveLength(2);
  });

  it('finishes with the real result and the actual peak time', () => {
    const [first, run] = addJobRun(withRealArea(), req(), NOW);
    let state = first;
    state = completeJobRun(state, run.id, real(), NOW + 30_000);
    const done = state.runs.find((r) => r.id === run.id)!;
    expect(done).toMatchObject({ status: 'succeeded', datetime: '2016-10-11T01:00', stats: { peakFlowCms: 1888.8 } });
    expect(done.result?.floodImage.url).toBe('/api/real-runs/abc/files/depth.png');
  });

  it('reads FIMbox times as UTC on the run day and passes other lines through', () => {
    const [a, b] = fimboxLog(['09:05:07 [INFO] x', 'Traceback'], NOW);
    expect(new Date(a.at).toISOString()).toBe('2026-12-17T09:05:07.000Z');
    expect(b).toMatchObject({ at: NOW, text: 'Traceback' });
  });
});

describe('mock store with a real run', () => {
  afterEach(() => vi.useRealTimers());

  it('follows the job to the real result', async () => {
    vi.useFakeTimers();
    const reports = [
      status({ stages: { streamflow: { state: 'running', startedAt: NOW } } }),
      status({ state: 'succeeded', stages: { streamflow: { state: 'done' }, floodmap: { state: 'done' } } }),
    ];
    const jobs: JobClient = {
      start: vi.fn(async () => 'job1'),
      status: vi.fn(async () => reports.shift()!),
      result: vi.fn(async () => real()),
    };
    const api = createMockApi(() => NOW, Promise.resolve(real()), jobs);
    await vi.advanceTimersByTimeAsync(0); // the exported run's area joins
    const run = await api.createRun(req());
    await vi.advanceTimersByTimeAsync(5000);

    expect(jobs.start).toHaveBeenCalledWith('03020202', '2016-10-09T12:00');
    const done = api.getSnapshot().runs.find((r) => r.id === run.id)!;
    expect(done.status).toBe('succeeded');
    expect(done.job).toEqual({ id: 'job1' });
    expect(done.result?.reach).toBe('11239447');
  });

  it('rides out a failed status poll instead of failing the run', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const jobs: JobClient = {
      start: vi.fn(async () => 'job1'),
      status: vi.fn(async () => {
        if (++calls === 1) throw new Error('network blip');
        return status({ state: 'succeeded', stages: { streamflow: { state: 'done' }, floodmap: { state: 'done' } } });
      }),
      result: vi.fn(async () => real()),
    };
    const api = createMockApi(() => NOW, Promise.resolve(real()), jobs);
    await vi.advanceTimersByTimeAsync(0);
    const run = await api.createRun(req());
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.getSnapshot().runs.find((r) => r.id === run.id)!.status).toBe('succeeded');
  });

  it('fails the run with the server’s message when the job can’t start', async () => {
    const jobs: JobClient = {
      start: vi.fn(async () => { throw new Error('The FIMbox environment isn’t installed on this machine'); }),
      status: vi.fn(), result: vi.fn(),
    };
    const api = createMockApi(() => NOW, Promise.resolve(real()), jobs);
    await Promise.resolve();
    await Promise.resolve();
    const run = await api.createRun(req());
    await vi.waitFor(() => expect(api.getSnapshot().runs.find((r) => r.id === run.id)!.status).toBe('failed'));
    expect(api.getSnapshot().runs.find((r) => r.id === run.id)!.error).toMatch(/isn’t installed/);
  });
});

// Lifecycle rules from design plan §6.1 (build once, share), §6.2 (wait, don't
// fail) and §7 (retry resumes at the failed stage), checked on the pure engine.
import { describe, expect, it } from 'vitest';
import type { Area, AreaStatus, NewRunRequest } from '../api/types';
import { DEFAULT_OPTIONS, DEMO_STAGE_MS } from '../sim/catalog';
import { retry, startRun, step, type SimState } from '../sim/engine';

function area(huc8: string, status: AreaStatus): Area {
  return { huc8, name: `Area ${huc8}`, state: 'TX', areaKm2: 3000, bbox: [-99, 29, -98, 30], status };
}

function freshState(...areas: Area[]): SimState {
  return {
    areas: Object.fromEntries(areas.map((a) => [a.huc8, a])),
    runs: [],
    nextId: 1,
    externalBuilds: {},
  };
}

function req(huc8: string): NewRunRequest {
  return { huc8, source: 'nwm_retro', datetime: '2020-05-01T12:00', options: DEFAULT_OPTIONS };
}

const AREA_BUILD_MS = DEMO_STAGE_MS.inputs + DEMO_STAGE_MS.terrain;
const EVENT_MS = DEMO_STAGE_MS.streamflow + DEMO_STAGE_MS.floodmap;

describe('startRun', () => {
  it('skips the area build on a Ready area', () => {
    const [, run] = startRun(freshState(area('A', 'ready')), req('A'), 0);
    expect(run.status).toBe('running');
    expect(run.stages.map((s) => s.state)).toEqual(['skipped', 'skipped', 'running', 'pending']);
  });

  it('builds an area that is not built and marks it building', () => {
    const [state, run] = startRun(freshState(area('A', 'not_built')), req('A'), 0);
    expect(run.status).toBe('building');
    expect(state.areas.A).toMatchObject({ status: 'building', buildingBy: 'you' });
  });

  it('waits, instead of failing, on an area another run is building', () => {
    const [s1] = startRun(freshState(area('A', 'not_built')), req('A'), 0);
    const [, second] = startRun(s1, req('A'), 1000);
    expect(second.status).toBe('waiting');
    expect(second.stages.every((s) => s.state === 'pending')).toBe(true);
  });

  it('rejects an unknown watershed', () => {
    expect(() => startRun(freshState(), req('nope'), 0)).toThrow(/Unknown HUC8/);
  });

  it('does not mutate the state it was given', () => {
    const before = freshState(area('A', 'not_built'));
    startRun(before, req('A'), 0);
    expect(before.runs).toHaveLength(0);
    expect(before.areas.A.status).toBe('not_built');
  });
});

describe('step', () => {
  it('returns the same object when nothing is due', () => {
    const [s] = startRun(freshState(area('A', 'ready')), req('A'), 0);
    expect(step(s, 10)).toBe(s);
  });

  it('finishes an event run on a Ready area after streamflow and flood map', () => {
    const [s] = startRun(freshState(area('A', 'ready')), req('A'), 0);
    const done = step(s, EVENT_MS);
    expect(done.runs[0].status).toBe('succeeded');
    expect(done.runs[0].finishedAt).toBe(EVENT_MS);
    expect(done.runs[0].stats?.floodedKm2).toBeGreaterThan(0);
  });

  it('shares a finished area build: the area turns Ready and the waiting run starts', () => {
    const [s1] = startRun(freshState(area('A', 'not_built')), req('A'), 0);
    const [s2] = startRun(s1, req('A'), 0);
    const after = step(s2, AREA_BUILD_MS);
    const [waiter, builder] = after.runs;
    expect(after.areas.A.status).toBe('ready');
    expect(builder.status).toBe('running');
    expect(waiter.status).toBe('running');
    expect(waiter.stages.slice(0, 2).map((s) => s.state)).toEqual(['skipped', 'skipped']);
  });

  it('catches up several stages in one step', () => {
    const [s] = startRun(freshState(area('A', 'not_built')), req('A'), 0);
    const after = step(s, AREA_BUILD_MS + EVENT_MS);
    expect(after.runs[0].status).toBe('succeeded');
    expect(after.runs[0].stages.every((st) => st.state === 'done')).toBe(true);
  });

  it('turns an area Ready when another user’s build finishes', () => {
    const s: SimState = {
      ...freshState({ ...area('A', 'building'), buildingBy: 'another user' }),
      externalBuilds: { A: 5000 },
    };
    const [withRun] = startRun(s, req('A'), 0);
    const after = step(withRun, 5000);
    expect(after.areas.A.status).toBe('ready');
    expect(after.externalBuilds).toEqual({});
    expect(after.runs[0].status).toBe('running');
  });
});

describe('private area builds', () => {
  it('builds its own terrain on a Ready area and leaves the shared build alone', () => {
    const [s, run] = startRun(freshState(area('A', 'ready')), { ...req('A'), privateBuild: true }, 0);
    expect(run.status).toBe('building');
    expect(run.stages[0].state).toBe('running');
    expect(s.areas.A.status).toBe('ready');
    const done = step(s, AREA_BUILD_MS + EVENT_MS);
    expect(done.runs[0].status).toBe('succeeded');
    expect(done.areas.A.status).toBe('ready');
  });

  it('does not mark a Not built area Ready when its private build finishes', () => {
    const [s] = startRun(freshState(area('A', 'not_built')), { ...req('A'), privateBuild: true }, 0);
    expect(s.areas.A.status).toBe('not_built');
    expect(step(s, AREA_BUILD_MS).areas.A.status).toBe('not_built');
  });
});

describe('retry', () => {
  function failedAtStreamflow(): SimState {
    const [s] = startRun(freshState(area('A', 'ready')), req('A'), 0);
    const run = s.runs[0];
    run.status = 'failed';
    run.error = 'NWM data service unavailable';
    run.stages[2].state = 'failed';
    return s;
  }

  it('resumes at the failed stage and keeps completed ones', () => {
    const after = retry(failedAtStreamflow(), 1, 100);
    const run = after.runs[0];
    expect(run.status).toBe('running');
    expect(run.error).toBeUndefined();
    expect(run.stages.map((s) => s.state)).toEqual(['skipped', 'skipped', 'running', 'pending']);
    expect(run.stages[2].startedAt).toBe(100);
  });

  it('ignores runs that have not failed', () => {
    const [s] = startRun(freshState(area('A', 'ready')), req('A'), 0);
    expect(retry(s, 1, 100)).toBe(s);
  });
});

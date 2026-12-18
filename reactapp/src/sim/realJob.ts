// reactapp/src/sim/realJob.ts — runs where FIMbox really runs (Run.job). The
// back end (lib/realJobs.ts) does the work; these pure functions only mirror
// its reports into the demo state, so the pages show real runs exactly like
// simulated ones. The simulation engine leaves runs with a job alone.
import type { LogLine, NewRunRequest, Run, StageKey } from '../api/types';
import type { JobStatus } from '../lib/realJobs';
import type { RealRun } from '../lib/realRun';
import { STAGES } from './catalog';
import type { SimState } from './engine';

/** A run goes to FIMbox when its area is built here and nothing needs a new build. */
export function runsForReal(area: { realRuns?: boolean } | undefined, req: NewRunRequest): boolean {
  return !!area?.realRuns && req.source === 'nwm_retro' && !req.privateBuild;
}

function withRun(state: SimState, id: number, edit: (run: Run) => void): SimState {
  const idx = state.runs.findIndex((r) => r.id === id);
  if (idx === -1) return state;
  const run = structuredClone(state.runs[idx]);
  edit(run);
  const runs = [...state.runs];
  runs[idx] = run;
  return { ...state, runs };
}

/** FIMbox's "HH:MM:SS [LEVEL] message" lines (UTC: the job pins TZ), timed on the day of `now`. */
export function fimboxLog(lines: string[], now: number): LogLine[] {
  return lines.map((line) => {
    const m = /^(\d\d):(\d\d):(\d\d)\s+(.*)$/.exec(line);
    if (!m) return { at: now, text: line, source: 'fimbox' };
    const at = new Date(now);
    at.setUTCHours(Number(m[1]), Number(m[2]), Number(m[3]), 0);
    return { at: at.getTime(), text: `FIMbox: ${m[4]}`, source: 'fimbox' };
  });
}

function eventStages(): Run['stages'] {
  return STAGES.map((s) => ({ key: s.key, state: s.areaBuild ? 'skipped' : 'pending' }));
}

/** Add a real run on a built area: stages 1–4 are reused, the event stages wait for FIMbox. */
export function addJobRun(state: SimState, req: NewRunRequest, now: number): [SimState, Run] {
  const area = state.areas[req.huc8];
  if (!area) throw new Error(`Unknown HUC8 ${req.huc8}`);
  const run: Run = {
    ...structuredClone(req),
    id: state.nextId,
    status: 'queued',
    stages: eventStages(),
    createdAt: now,
    log: [
      { at: now, text: `Run #${state.nextId} queued for ${area.name}: a real FIMbox run on this machine` },
      { at: now, text: 'Area already built here; reusing it (stages 1–4 skipped)' },
    ],
  };
  return [{ ...state, nextId: state.nextId + 1, runs: [run, ...state.runs] }, run];
}

/** Attach the back end's job id once it has accepted the run. */
export function attachJob(state: SimState, id: number, jobId: string, now: number): SimState {
  return withRun(state, id, (run) => {
    run.job = { id: jobId };
    run.status = 'running';
    run.error = undefined;
    run.log.push({ at: now, text: `FIMbox job ${jobId} started` });
  });
}

/** Mirror a job status report into the run. */
export function applyJobStatus(state: SimState, id: number, status: JobStatus, now: number): SimState {
  return withRun(state, id, (run) => {
    for (const key of ['streamflow', 'floodmap'] as const satisfies readonly StageKey[]) {
      const reported = status.stages[key];
      const stage = run.stages.find((s) => s.key === key)!;
      if (reported) Object.assign(stage, { state: reported.state, startedAt: reported.startedAt, endedAt: reported.endedAt });
    }
    run.log = [...run.log.filter((l) => l.source !== 'fimbox'), ...fimboxLog(status.log, now)];
    if (status.state === 'failed') {
      run.status = 'failed';
      run.error = `FIMbox stopped: ${status.error ?? 'no reason given'}. Retry starts the event again.`;
      run.stages.filter((s) => s.state === 'running').forEach((s) => { s.state = 'failed'; });
    }
  });
}

/** The job finished and its files loaded: the run shows the real result. */
export function completeJobRun(state: SimState, id: number, real: RealRun, now: number): SimState {
  return withRun(state, id, (run) => {
    run.status = 'succeeded';
    run.finishedAt = now;
    run.datetime = real.peakTime;
    run.stats = real.stats;
    run.result = real.result;
    run.log.push({ at: now, text: `Mapped the NWM retrospective peak (${real.stats.peakFlowCms} m³/s at ${real.peakTime.replace('T', ' ')} UTC)` });
  });
}

/** The run couldn't start or its result couldn't load. */
export function failJobRun(state: SimState, id: number, message: string, now: number): SimState {
  return withRun(state, id, (run) => {
    run.status = 'failed';
    run.error = message;
    run.log.push({ at: now, text: `ERROR: ${message}` });
    const stage = run.stages.find((s) => s.state === 'running') ?? run.stages.find((s) => s.state === 'pending');
    if (stage) stage.state = 'failed';
  });
}

/** Start over after a failure: event stages back to pending, a new job to come. */
export function restartJobRun(state: SimState, id: number, now: number): SimState {
  return withRun(state, id, (run) => {
    run.status = 'queued';
    run.error = undefined;
    run.job = undefined;
    run.stages = eventStages();
    run.log.push({ at: now, text: 'Retry: starting the FIMbox event again' });
  });
}

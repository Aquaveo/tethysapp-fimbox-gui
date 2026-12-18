// reactapp/src/sim/engine.ts — a pure, clock-driven model of the run lifecycle
// in design plan §6.1, §6.2 and §7. It stands in for the back end in the demo:
//
//  * an area build (stages 1–4) happens once per watershed and is shared;
//  * a run on a Ready area skips straight to Streamflow;
//  * a run on an area someone else is building waits instead of failing;
//  * a failed run retries from the stage that failed.
//
// Every function takes the current time and returns a new state; nothing here
// reads the clock or touches the DOM, so it is unit-tested directly.
import type { Area, LogLine, NewRunRequest, Run, StageKey, StageProgress } from '../api/types';
import { DEMO_STAGE_MS, FLOW_SOURCE_LABEL, STAGES, STAGE_LABEL } from './catalog';
import { flowAt, syntheticHydrograph, unitHash } from '../lib/hydrograph';

export interface SimState {
  areas: Record<string, Area>;
  runs: Run[];
  nextId: number;
  /** Builds started by other users: huc8 → time the build finishes. */
  externalBuilds: Record<string, number>;
}

const STAGE_LOG: Record<StageKey, { start: string; end: string }> = {
  inputs: {
    start: 'getAllInputData: downloading 3DEP elevation, NHDPlus, FEMA NFHL, NLD levees, OSM bridges, USGS gages',
    end: 'Stage inputs complete',
  },
  terrain: {
    start: 'calculate_allbranches: building HAND rasters and synthetic rating curves per branch',
    end: 'HAND and rating curves complete; area build is now shared',
  },
  streamflow: { start: 'Fetching streamflow', end: 'Streamflow complete' },
  floodmap: {
    start: 'generateFIM: inundating branches and mosaicking extent and depth',
    end: 'Flood map complete',
  },
};

function cloneState(s: SimState): SimState {
  return structuredClone(s);
}

function log(run: Run, at: number, text: string): void {
  run.log.push({ at, text } satisfies LogLine);
}

function stage(run: Run, key: StageKey): StageProgress {
  const st = run.stages.find((s) => s.key === key);
  if (!st) throw new Error(`run ${run.id} has no stage ${key}`);
  return st;
}

function startStage(run: Run, key: StageKey, at: number): void {
  const st = stage(run, key);
  st.state = 'running';
  st.startedAt = at;
  st.endedAt = undefined;
  const msg = key === 'streamflow'
    ? `${STAGE_LOG.streamflow.start} from ${FLOW_SOURCE_LABEL[run.source]} for ${run.datetime}`
    : STAGE_LOG[key].start;
  log(run, at, msg);
}

function skipAreaBuild(run: Run, at: number): void {
  for (const s of STAGES.filter((x) => x.areaBuild)) {
    const st = stage(run, s.key);
    if (st.state !== 'done') st.state = 'skipped';
  }
  log(run, at, `Shared area build found for HUC8 ${run.huc8}; skipping stages 1–4`);
}

function finish(run: Run, area: Area, at: number): void {
  const flows = syntheticHydrograph(run.huc8, run.datetime.slice(0, 10), area.areaKm2);
  const h = unitHash(`${run.huc8}|${run.datetime}|${run.options.manningsN}`);
  run.status = 'succeeded';
  run.finishedAt = at;
  run.stats = {
    floodedKm2: Math.round(area.areaKm2 * (0.015 + 0.04 * h) * 10) / 10,
    maxDepthM: Math.round((2.5 + 4 * h) * 10) / 10,
    peakFlowCms: flowAt(flows, Date.parse(run.datetime)).q,
  };
  log(run, at, 'Run finished; results published as map layers');
}

/** Start a run. Throws if the watershed isn't in the catalog. */
export function startRun(state: SimState, req: NewRunRequest, now: number): [SimState, Run] {
  const next = cloneState(state);
  const area = next.areas[req.huc8];
  if (!area) throw new Error(`Unknown HUC8 ${req.huc8}`);

  const run: Run = {
    ...structuredClone(req),
    id: next.nextId++,
    status: 'queued',
    stages: STAGES.map((s) => ({ key: s.key, state: 'pending' })),
    createdAt: now,
    log: [],
  };
  log(run, now, `Run #${run.id} queued for HUC8 ${area.huc8} (${area.name})`);

  if (run.privateBuild) {
    run.status = 'building';
    log(run, now, 'Custom terrain settings: building a private area build (not shared, shared build untouched)');
    startStage(run, 'inputs', now);
  } else if (area.status === 'ready') {
    run.status = 'running';
    skipAreaBuild(run, now);
    startStage(run, 'streamflow', now);
  } else if (area.status === 'building') {
    run.status = 'waiting';
    log(run, now, `Area is being built by ${area.buildingBy ?? 'another run'}; waiting for it (one writer per area)`);
  } else {
    run.status = 'building';
    area.status = 'building';
    area.buildingBy = 'you';
    log(run, now, 'No area build yet; this run builds it and shares it with later runs');
    startStage(run, 'inputs', now);
  }
  next.runs.unshift(run);
  return [next, run];
}

/** Advance every run to time `now`. Returns the same object when nothing changed. */
export function step(state: SimState, now: number): SimState {
  const due = state.runs.some((r) => {
    if (r.job) return false; // real runs are driven by the back end
    if (r.status === 'waiting') return state.areas[r.huc8]?.status === 'ready';
    if (r.status !== 'building' && r.status !== 'running') return false;
    const cur = r.stages.find((s) => s.state === 'running');
    return !!cur && now - (cur.startedAt ?? now) >= DEMO_STAGE_MS[cur.key];
  });
  const extDue = Object.values(state.externalBuilds).some((t) => now >= t);
  if (!due && !extDue) return state;

  const next = cloneState(state);

  for (const [huc8, endsAt] of Object.entries(next.externalBuilds)) {
    if (now >= endsAt) {
      next.areas[huc8].status = 'ready';
      next.areas[huc8].buildingBy = undefined;
      delete next.externalBuilds[huc8];
    }
  }

  for (const run of next.runs) {
    if (run.job) continue;
    if (run.status !== 'building' && run.status !== 'running') continue;
    const area = next.areas[run.huc8];
    // A stage can finish and the next one start inside one step (e.g. after the
    // tab was in the background), so loop until the current stage is still due.
    for (;;) {
      const cur = run.stages.find((s) => s.state === 'running');
      if (!cur || cur.startedAt === undefined) break;
      const endAt = cur.startedAt + DEMO_STAGE_MS[cur.key];
      if (now < endAt) break;
      cur.state = 'done';
      cur.endedAt = endAt;
      log(run, endAt, STAGE_LOG[cur.key].end);
      if (cur.key === 'terrain' && run.status === 'building') {
        if (!run.privateBuild) {
          area.status = 'ready';
          area.buildingBy = undefined;
        }
        run.status = 'running';
      }
      const idx = STAGES.findIndex((s) => s.key === cur.key);
      const nextStage = STAGES[idx + 1];
      if (nextStage) startStage(run, nextStage.key, endAt);
      else {
        finish(run, area, endAt);
        break;
      }
    }
  }

  for (const run of next.runs) {
    if (run.status === 'waiting' && next.areas[run.huc8].status === 'ready') {
      run.status = 'running';
      skipAreaBuild(run, now);
      startStage(run, 'streamflow', now);
    }
  }
  return next;
}

/** Retry a failed run from the stage that failed; completed stages are kept. */
export function retry(state: SimState, id: number, now: number): SimState {
  const next = cloneState(state);
  const run = next.runs.find((r) => r.id === id);
  if (!run || run.status !== 'failed') return state;
  const failed = run.stages.find((s) => s.state === 'failed');
  if (!failed) return state;
  const area = next.areas[run.huc8];
  const isAreaStage = STAGES.find((s) => s.key === failed.key)?.areaBuild ?? false;

  run.error = undefined;
  log(run, now, `Retry: resuming at ${STAGE_LABEL[failed.key]} (completed stages are kept)`);
  if (isAreaStage && area.status === 'ready') {
    failed.state = 'pending';
    run.status = 'running';
    skipAreaBuild(run, now);
    startStage(run, 'streamflow', now);
  } else if (isAreaStage && area.status === 'building') {
    failed.state = 'pending';
    run.status = 'waiting';
  } else {
    run.status = isAreaStage ? 'building' : 'running';
    if (isAreaStage) {
      area.status = 'building';
      area.buildingBy = 'you';
    }
    startStage(run, failed.key, now);
  }
  return next;
}

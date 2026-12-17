// reactapp/src/sim/mockStore.ts — the demo's stand-in for the Tethys back end.
// Holds a SimState in memory, advances it on a timer with the pure engine, and
// exposes it through the FimboxApi interface. A page refresh resets the demo.
import type { FimboxApi, Snapshot } from '../api/client';
import type { NewRunRequest } from '../api/types';
import type { Feature } from 'geojson';
import { areaOutline } from '../lib/wbd';
import type { RealRun } from '../lib/realRun';
import * as realJobs from '../lib/realJobs';
import { retry, startRun, step, type SimState } from './engine';
import { addJobRun, applyJobStatus, attachJob, completeJobRun, failJobRun, restartJobRun, runsForReal } from './realJob';
import { addRealRun, seedState } from './seed';

/** The back end calls for real runs; tests pass a fake. */
export interface JobClient {
  start(huc8: string, datetime: string): Promise<string>;
  status(id: string): Promise<realJobs.JobStatus>;
  result(id: string): Promise<RealRun>;
}

const realJobClient: JobClient = { start: realJobs.startRealJob, status: realJobs.jobStatus, result: realJobs.jobResult };
const POLL_MS = 1500;
/** Give up on a job after this long, or after this many failed polls in a row. */
const JOB_TIMEOUT_MS = 10 * 60_000;
const MAX_POLL_FAILURES = 3;


const TICK_MS = 250;

/**
 * @param realRun the exported real FIMbox run, if any (lib/realRun.ts); when it
 *   resolves to a run, the run and its area join the demo.
 */
export function createMockApi(
  clock: () => number = Date.now,
  realRun: Promise<RealRun | null> = Promise.resolve(null),
  jobs: JobClient = realJobClient,
): FimboxApi {
  let state: SimState = seedState(clock());
  // Outlines that come with a run instead of from the USGS service.
  const knownOutlines: Record<string, Feature> = {};
  let snapshot: Snapshot = toSnapshot(state);
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;

  function toSnapshot(s: SimState): Snapshot {
    return { areas: Object.values(s.areas), runs: s.runs };
  }

  function commit(next: SimState) {
    if (next === state) return;
    state = next;
    snapshot = toSnapshot(state);
    listeners.forEach((l) => l());
  }

  function ensureTicking() {
    if (timer === undefined) timer = setInterval(() => commit(step(state, clock())), TICK_MS);
  }

  void realRun.then((real) => {
    if (!real) return;
    knownOutlines[real.area.huc8] = real.outline;
    commit(addRealRun(state, real, clock()));
  });

  const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

  /** Start the back-end job for run `id`, then follow it until it ends. */
  async function runJob(id: number, req: NewRunRequest) {
    let jobId: string;
    try {
      jobId = await jobs.start(req.huc8, req.datetime);
    } catch (err) {
      commit(failJobRun(state, id, `Couldn't start FIMbox: ${message(err)}`, clock()));
      return;
    }
    commit(attachJob(state, id, jobId, clock()));
    const startedAt = clock();
    let failures = 0;
    for (;;) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      if (clock() - startedAt > JOB_TIMEOUT_MS) {
        commit(failJobRun(state, id, 'The FIMbox job took over 10 minutes. It may have stopped, or still be running (then a retry waits for it).', clock()));
        return;
      }
      let status: realJobs.JobStatus;
      try {
        status = await jobs.status(jobId);
        failures = 0;
      } catch (err) {
        // A blip shouldn't fail a run that is still going (Retry would start a duplicate).
        if (++failures < MAX_POLL_FAILURES) continue;
        commit(failJobRun(state, id, `Lost track of the FIMbox job: ${message(err)}`, clock()));
        return;
      }
      commit(applyJobStatus(state, id, status, clock()));
      if (status.state === 'failed') return;
      if (status.state === 'succeeded') break;
    }
    try {
      commit(completeJobRun(state, id, await jobs.result(jobId), clock()));
    } catch (err) {
      commit(failJobRun(state, id, `FIMbox finished but its map couldn't load: ${message(err)}`, clock()));
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      ensureTicking();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer !== undefined) {
          clearInterval(timer);
          timer = undefined;
        }
      };
    },
    async createRun(req: NewRunRequest) {
      if (runsForReal(state.areas[req.huc8], req)) {
        const [next, run] = addJobRun(state, req, clock());
        commit(next);
        void runJob(run.id, req);
        return run;
      }
      const [next, run] = startRun(state, req, clock());
      commit(next);
      return run;
    },
    async retryRun(id: number) {
      const run = state.runs.find((r) => r.id === id);
      if (run && run.status === 'failed' && runsForReal(state.areas[run.huc8], run)) {
        commit(restartJobRun(state, id, clock()));
        void runJob(id, run);
        return;
      }
      commit(retry(state, id, clock()));
    },
    areaGeometry(huc8: string) {
      const area = state.areas[huc8];
      if (!area) return Promise.reject(new Error(`Unknown HUC8 ${huc8}`));
      return knownOutlines[huc8] ? Promise.resolve(knownOutlines[huc8]) : areaOutline(area);
    },
  };
}

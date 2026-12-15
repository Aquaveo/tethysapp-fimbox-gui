// reactapp/src/sim/mockStore.ts — the demo's stand-in for the Tethys back end.
// Holds a SimState in memory, advances it on a timer with the pure engine, and
// exposes it through the FimboxApi interface. A page refresh resets the demo.
import type { FimboxApi, Snapshot } from '../api/client';
import type { NewRunRequest } from '../api/types';
import { areaOutline } from '../lib/wbd';
import { retry, startRun, step, type SimState } from './engine';
import { seedState } from './seed';

const TICK_MS = 250;

export function createMockApi(clock: () => number = Date.now): FimboxApi {
  let state: SimState = seedState(clock());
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
      const [next, run] = startRun(state, req, clock());
      commit(next);
      return run;
    },
    async retryRun(id: number) {
      commit(retry(state, id, clock()));
    },
    areaGeometry(huc8: string) {
      const area = state.areas[huc8];
      if (!area) return Promise.reject(new Error(`Unknown HUC8 ${huc8}`));
      return areaOutline(area);
    },
  };
}

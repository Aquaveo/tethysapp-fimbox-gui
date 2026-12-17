// reactapp/src/api/client.ts — the boundary between the pages and the back end.
// Pages call `api` and read a snapshot through useFimbox(); they never know
// whether the data is mocked. Phase 1 adds a Tethys-backed implementation of
// FimboxApi and swaps it in here.
import { useSyncExternalStore } from 'react';
import type { Feature } from 'geojson';
import type { Area, NewRunRequest, Run } from './types';
import { createMockApi } from '../sim/mockStore';
import { loadRealRun } from '../lib/realRun';

export interface Snapshot {
  areas: Area[];
  runs: Run[];
}

export interface FimboxApi {
  /** The current snapshot; must return the same object until something changes. */
  getSnapshot(): Snapshot;
  subscribe(listener: () => void): () => void;
  createRun(req: NewRunRequest): Promise<Run>;
  retryRun(id: number): Promise<void>;
  /** Watershed outline as GeoJSON, for the map. */
  areaGeometry(huc8: string): Promise<Feature>;
}

export const api: FimboxApi = createMockApi(Date.now, loadRealRun());

export function useFimbox(): Snapshot {
  return useSyncExternalStore(api.subscribe, api.getSnapshot);
}

export const IS_DEMO = true;

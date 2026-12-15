// reactapp/src/api/types.ts — the shapes the front end exchanges with the back
// end. The demo fills them from a mock store (sim/mockStore.ts); Phase 1 will
// fill them from the Tethys API without changing the pages.

/** A HUC8 watershed and the state of its shared area build (design plan §6.1). */
export type AreaStatus = 'ready' | 'building' | 'not_built';

export interface Area {
  huc8: string;
  name: string;
  state: string;
  areaKm2: number;
  /** [west, south, east, north] in degrees, used to frame the map. */
  bbox: [number, number, number, number];
  status: AreaStatus;
  /** Who is building it right now, when status is 'building'. */
  buildingBy?: 'you' | 'another user';
}

/** Streamflow sources a run can use (design plan §4.2, step 2). */
export type FlowSourceId = 'nwm_retro' | 'nwm_analysis' | 'nwm_forecast' | 'usgs' | 'geoglows';

export interface RunOptions {
  outputs: { extent: boolean; depth: boolean };
  manningsN: number;
  femaComparison: boolean;
  /** Advanced overrides of FIMbox settings, keyed "Class.field"; defaults are left out. */
  advanced: Record<string, boolean | number | string>;
}

export interface NewRunRequest {
  huc8: string;
  source: FlowSourceId;
  /** ISO date-time of the flow to map, e.g. the hydrograph peak. */
  datetime: string;
  options: RunOptions;
  /** Custom terrain settings: the run builds its own, unshared area build (§6.1). */
  privateBuild?: boolean;
}

/** Run states from the lifecycle in design plan §7. */
export type RunStatus = 'queued' | 'waiting' | 'building' | 'running' | 'succeeded' | 'failed';

/** The four stages the progress screen shows (§4.3). */
export type StageKey = 'inputs' | 'terrain' | 'streamflow' | 'floodmap';
export type StageState = 'pending' | 'running' | 'done' | 'skipped' | 'failed';

export interface StageProgress {
  key: StageKey;
  state: StageState;
  startedAt?: number;
  endedAt?: number;
}

export interface LogLine {
  at: number;
  text: string;
}

export interface RunStats {
  floodedKm2: number;
  maxDepthM: number;
  peakFlowCms: number;
}

export interface Run extends NewRunRequest {
  id: number;
  status: RunStatus;
  stages: StageProgress[];
  createdAt: number;
  finishedAt?: number;
  /** Plain-language reason, set when status is 'failed'. */
  error?: string;
  log: LogLine[];
  stats?: RunStats;
}

// reactapp/src/api/types.ts — the shapes the front end exchanges with the back
// end. The demo fills them from a mock store (sim/mockStore.ts); Phase 1 will
// fill them from the Tethys API without changing the pages.
import type { FeatureCollection } from 'geojson';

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
  /** Built on this machine, so runs here really run FIMbox (lib/realJobs.ts). */
  realRuns?: boolean;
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
  /** 'fimbox' for lines copied from FIMbox's own processing.log. */
  source?: 'fimbox';
}

export interface RunStats {
  floodedKm2: number;
  maxDepthM: number;
  peakFlowCms: number;
}

/**
 * What a real FIMbox run produced, for runs that have it. In the demo only the
 * exported run (scripts/export_real_run.py) does; Phase 1 fills it for every
 * finished run, with GeoServer layers in place of the image.
 */
export interface RunResult {
  /** Depth classes as one picture, and its corners (TL, TR, BR, BL) in degrees. */
  floodImage: { url: string; coordinates: [number, number][] };
  streams: FeatureCollection;
  /** Hourly flows on the biggest reach around the mapped peak. */
  flows: { t: number; q: number }[];
  reach: string;
  downloads: { extent: string; depth: string };
  fimboxVersion: string;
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
  result?: RunResult;
  /** Set when FIMbox really runs this run: the back end's job id. */
  job?: { id: string };
}

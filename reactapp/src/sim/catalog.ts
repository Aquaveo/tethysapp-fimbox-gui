// reactapp/src/sim/catalog.ts — fixed lists the demo and the pages share:
// stage labels, flow sources, default options. The values marked "demo" are
// placeholders until Phase 0 and FIMbox's exported settings replace them.
import type { FlowSourceId, RunOptions, RunStatus, StageKey } from '../api/types';

export const STAGES: { key: StageKey; label: string; areaBuild: boolean }[] = [
  { key: 'inputs', label: 'Stage inputs', areaBuild: true },
  { key: 'terrain', label: 'Terrain (HAND + rating curves)', areaBuild: true },
  { key: 'streamflow', label: 'Streamflow', areaBuild: false },
  { key: 'floodmap', label: 'Flood map', areaBuild: false },
];

export const STAGE_LABEL: Record<StageKey, string> = Object.fromEntries(
  STAGES.map((s) => [s.key, s.label]),
) as Record<StageKey, string>;

/**
 * Typical event-stage times of a real run on the small Neuse area (Phase 0,
 * docs/phase0-benchmark.md), used only to fill the progress bars.
 */
export const REAL_STAGE_MS: Record<StageKey, number> = { inputs: 1, terrain: 1, streamflow: 22000, floodmap: 4000 };

/** Demo stage durations in ms. Real numbers come from the Phase 0 benchmark. */
export const DEMO_STAGE_MS: Record<StageKey, number> = {
  inputs: 6000,
  terrain: 10000,
  streamflow: 4000,
  floodmap: 6000,
};

export const STATUS_LABEL: Record<RunStatus, string> = {
  queued: 'Queued',
  waiting: 'Waiting for area',
  building: 'Building area',
  running: 'Running',
  succeeded: 'Done',
  failed: 'Failed',
};

export interface FlowSource {
  id: FlowSourceId;
  label: string;
  blurb: string;
  /** Inclusive date range offered by the picker, as offsets or fixed ISO dates. */
  range: (today: Date) => { min: string; max: string };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

// Date ranges are demo approximations; confirm them against FIMbox's
// streamflow module before Phase 1.
export const FLOW_SOURCES: FlowSource[] = [
  {
    id: 'nwm_retro',
    label: 'NWM Retrospective',
    blurb: 'Historical simulated flows',
    range: () => ({ min: '1979-02-01', max: '2023-01-31' }),
  },
  {
    id: 'nwm_analysis',
    label: 'NWM Analysis',
    blurb: 'Recent flows, last 30 days',
    range: (t) => ({ min: iso(addDays(t, -30)), max: iso(t) }),
  },
  {
    id: 'nwm_forecast',
    label: 'NWM Forecast',
    blurb: 'Upcoming flows, next 10 days',
    range: (t) => ({ min: iso(t), max: iso(addDays(t, 10)) }),
  },
  {
    id: 'usgs',
    label: 'USGS gauges',
    blurb: 'Observed flows at stream gauges',
    range: (t) => ({ min: '1990-01-01', max: iso(t) }),
  },
  {
    id: 'geoglows',
    label: 'GEOGLOWS',
    blurb: 'Global retrospective and forecast',
    range: (t) => ({ min: '1940-01-01', max: iso(addDays(t, 15)) }),
  },
];

export const FLOW_SOURCE_LABEL: Record<FlowSourceId, string> = Object.fromEntries(
  FLOW_SOURCES.map((s) => [s.id, s.label]),
) as Record<FlowSourceId, string>;

export const DEFAULT_OPTIONS: RunOptions = {
  outputs: { extent: true, depth: true },
  manningsN: 0.06,
  femaComparison: false,
  advanced: {},
};

/** Clamp a date into a source's range, so switching sources keeps a valid pick. */
export function clampDate(date: string, range: { min: string; max: string }): string {
  if (date < range.min) return range.min;
  if (date > range.max) return range.max;
  return date;
}

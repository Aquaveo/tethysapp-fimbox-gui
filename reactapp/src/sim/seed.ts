// reactapp/src/sim/seed.ts — the demo's starting point: five real HUC8
// watersheds (names, areas and extents from the USGS Watershed Boundary
// Dataset) in each area-build state, and a few past runs, matching the mockups
// in design plan §4. Nothing here is real run output.
import type { Area, Run } from '../api/types';
import { DEFAULT_OPTIONS, STAGES } from './catalog';
import type { SimState } from './engine';

export const DEMO_AREAS: Area[] = [
  {
    huc8: '12100201', name: 'Upper Guadalupe', state: 'TX', areaKm2: 3710.5,
    bbox: [-99.694, 29.799, -98.179, 30.264], status: 'ready',
  },
  {
    huc8: '12100202', name: 'Middle Guadalupe', state: 'TX', areaKm2: 5538.5,
    bbox: [-98.355, 29.030, -97.086, 29.934], status: 'not_built',
  },
  {
    huc8: '03160204', name: 'Mobile-Tensaw', state: 'AL', areaKm2: 2364.8,
    bbox: [-88.309, 30.605, -87.735, 31.166], status: 'building', buildingBy: 'another user',
  },
  {
    huc8: '03160203', name: 'Lower Tombigbee', state: 'AL', areaKm2: 4175.5,
    bbox: [-88.417, 31.123, -87.616, 31.946], status: 'not_built',
  },
  {
    huc8: '07080209', name: 'Lower Iowa', state: 'IA', areaKm2: 4366.1,
    bbox: [-92.742, 41.019, -91.012, 41.781], status: 'ready',
  },
];

const MIN = 60_000;

function pastRun(partial: Partial<Run> & Pick<Run, 'id' | 'huc8' | 'source' | 'datetime' | 'status'>): Run {
  return {
    options: DEFAULT_OPTIONS,
    stages: STAGES.map((s) => ({ key: s.key, state: 'pending' })),
    createdAt: 0,
    log: [],
    ...partial,
  };
}

export function seedState(now: number): SimState {
  const done = pastRun({
    id: 41, huc8: '12100201', source: 'usgs', datetime: '2025-07-04T09:00', status: 'succeeded',
    createdAt: now - 3 * 24 * 60 * MIN, finishedAt: now - 3 * 24 * 60 * MIN + 7 * MIN,
    stats: { floodedKm2: 96.4, maxDepthM: 6.1, peakFlowCms: 312.6 },
  });
  done.stages = done.stages.map((s, i) => ({ ...s, state: i < 2 ? 'skipped' : 'done' }));
  done.log = [
    { at: done.createdAt, text: 'Run #41 queued for HUC8 12100201 (Upper Guadalupe)' },
    { at: done.createdAt, text: 'Shared area build found for HUC8 12100201; skipping stages 1–4' },
    { at: done.finishedAt!, text: 'Run finished; results published as map layers' },
  ];

  const waiting = pastRun({
    id: 40, huc8: '03160204', source: 'nwm_forecast', datetime: new Date(now + 2 * 24 * 60 * MIN).toISOString().slice(0, 13) + ':00',
    status: 'waiting', createdAt: now - 4 * MIN,
  });
  waiting.log = [
    { at: waiting.createdAt, text: 'Run #40 queued for HUC8 03160204 (Mobile-Tensaw)' },
    { at: waiting.createdAt, text: 'Area is being built by another user; waiting for it (one writer per area)' },
  ];

  const failed = pastRun({
    id: 38, huc8: '07080209', source: 'nwm_analysis', datetime: new Date(now - 5 * 24 * 60 * MIN).toISOString().slice(0, 13) + ':00',
    status: 'failed', createdAt: now - 26 * 60 * MIN,
    error: 'The NWM data service didn’t respond (HTTP 503). Your area build is safe; Retry resumes at Streamflow.',
  });
  failed.stages = failed.stages.map((s, i) => ({ ...s, state: i < 2 ? 'skipped' : i === 2 ? 'failed' : 'pending' }));
  failed.log = [
    { at: failed.createdAt, text: 'Run #38 queued for HUC8 07080209 (Lower Iowa)' },
    { at: failed.createdAt, text: 'Shared area build found for HUC8 07080209; skipping stages 1–4' },
    { at: failed.createdAt, text: 'Fetching streamflow from NWM Analysis' },
    { at: failed.createdAt + MIN, text: 'ERROR: NWM analysis request failed after 3 retries (HTTP 503)' },
  ];

  return {
    areas: Object.fromEntries(DEMO_AREAS.map((a) => [a.huc8, structuredClone(a)])),
    runs: [waiting, done, failed],
    nextId: 44,
    // The other user's Mobile-Tensaw build finishes 40 s into the demo, so the
    // audience sees run #40 move from "Waiting for area" to "Running".
    externalBuilds: { '03160204': now + 40_000 },
  };
}

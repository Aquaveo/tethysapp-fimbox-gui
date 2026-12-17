// reactapp/src/lib/realRun.ts — load the real FIMbox run that
// scripts/export_real_run.py writes to public/real-run/. The bundle is
// git-ignored (it is geospatial data), so a fresh checkout has none and the
// demo runs without it.
import type { Feature, FeatureCollection } from 'geojson';
import type { Area, RunResult, RunStats } from '../api/types';

/** The parts of a real run the mock store needs to add it to the demo. */
export interface RealRun {
  area: Area;
  outline: Feature;
  stats: RunStats;
  /** ISO date-time of the mapped peak, e.g. 2019-02-27T14:00. */
  peakTime: string;
  result: RunResult;
}

interface Bundle {
  name: string;
  state: string;
  huc8: string;
  bbox: [number, number, number, number];
  outline: FeatureCollection;
  streams: FeatureCollection;
  flood: { image: string; coordinates: [number, number][] };
  stats: RunStats;
  flow: { reach: string; peakTime: string; points: { t: number; q: number }[] };
  downloads: { extent: string; depth: string };
  fimboxVersion: string;
}

const KM_PER_DEG = 111.32;

const isPair = (c: unknown) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite);

/** Turn run.json into a RealRun; throws if the bundle is malformed. */
export function parseRealRun(raw: unknown, dir: string): RealRun {
  const b = raw as Bundle;
  const outline = b?.outline?.features?.[0];
  const corners = b?.flood?.coordinates;
  if (!outline || !b.flood?.image || !Array.isArray(corners) || corners.length !== 4 || !corners.every(isPair)
    || !b.stats || !b.streams || !b.flow?.points?.length) {
    throw new Error('real-run/run.json is missing its outline, flood image and corners, stats, streams or flows');
  }
  const [w, s, e, n] = b.bbox;
  const midLat = ((s + n) / 2) * (Math.PI / 180);
  return {
    area: {
      huc8: b.huc8,
      name: b.name,
      state: b.state,
      areaKm2: Math.round((e - w) * (n - s) * KM_PER_DEG * KM_PER_DEG * Math.cos(midLat) * 10) / 10,
      bbox: b.bbox,
      status: 'ready',
      realRuns: true,
    },
    outline: { ...outline, properties: { huc8: b.huc8 } },
    stats: b.stats,
    peakTime: b.flow.peakTime,
    result: {
      floodImage: { url: dir + b.flood.image, coordinates: b.flood.coordinates },
      streams: b.streams,
      flows: b.flow.points,
      reach: b.flow.reach,
      downloads: { extent: dir + b.downloads.extent, depth: dir + b.downloads.depth },
      fimboxVersion: b.fimboxVersion,
    },
  };
}

/**
 * Fetch the exported run, or null when there isn't one. The Vite dev server
 * answers a missing file with index.html, so anything that isn't JSON counts
 * as "no bundle". A bundle that is there but broken is logged, not shown.
 */
export async function loadRealRun(base: string = import.meta.env.BASE_URL): Promise<RealRun | null> {
  const dir = `${base}real-run/`;
  let res: Response;
  try {
    res = await fetch(`${dir}run.json`, { cache: 'no-store' });
  } catch (err) {
    console.warn('Could not fetch the real FIMbox run bundle', err);
    return null;
  }
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null;
  try {
    return parseRealRun(await res.json(), dir);
  } catch (err) {
    console.warn('Ignoring the real FIMbox run bundle:', err);
    return null;
  }
}

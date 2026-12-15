// reactapp/src/lib/hydrograph.ts — a made-up but plausible hydrograph for the
// demo's step 2 chart and results panel. Deterministic: the same watershed and
// date always give the same curve. Phase 1 replaces this with flows from the
// chosen source.

export interface FlowPoint {
  t: number; // ms since epoch
  q: number; // m³/s
}

/** Small string hash → [0, 1), so curves vary by watershed and date. */
export function unitHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

const HOUR = 3_600_000;

/**
 * Hourly flows for the 7 days centred on `date` (YYYY-MM-DD). The peak falls
 * somewhere in the middle two days; its size scales with the watershed area.
 */
export function syntheticHydrograph(huc8: string, date: string, areaKm2: number): FlowPoint[] {
  const h = unitHash(`${huc8}|${date}`);
  const centre = Date.parse(`${date}T12:00:00Z`);
  const start = centre - 3.5 * 24 * HOUR;
  const peakAt = centre + (h - 0.5) * 36 * HOUR;
  const base = 0.004 * areaKm2;
  const peak = base * (8 + 14 * h);
  const rise = 10 * HOUR;
  const fall = 30 * HOUR;
  const pts: FlowPoint[] = [];
  for (let i = 0; i <= 7 * 24; i++) {
    const t = start + i * HOUR;
    const dt = t - peakAt;
    const shape = dt < 0 ? Math.exp(-((dt / rise) ** 2)) : Math.exp(-dt / fall);
    pts.push({ t, q: Math.round((base + (peak - base) * shape) * 10) / 10 });
  }
  return pts;
}

export function peakOf(points: FlowPoint[]): FlowPoint {
  return points.reduce((best, p) => (p.q > best.q ? p : best), points[0]);
}

/** The flow at (or nearest to) time `t`. */
export function flowAt(points: FlowPoint[], t: number): FlowPoint {
  return points.reduce((best, p) => (Math.abs(p.t - t) < Math.abs(best.t - t) ? p : best), points[0]);
}

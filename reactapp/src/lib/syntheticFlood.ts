// reactapp/src/lib/syntheticFlood.ts — a made-up flood for the demo's results
// map: a meandering river across the watershed with three depth corridors
// around it, clipped to the watershed outline. It is NOT FIMbox output; Phase 1
// replaces it with the extent and depth rasters GeoServer publishes per run.
//
// Corridors are drawn as wide lines (width in metres, scaled with zoom) rather
// than offset polygons: offset polygons fold over themselves on tight bends.
import type { Feature, FeatureCollection, MultiLineString, Polygon, MultiPolygon, Position } from 'geojson';
import type { Area } from '../api/types';
import { unitHash } from './hydrograph';

export const DEPTH_CLASSES = [
  { label: '0–1 m', color: '#9ecae1' },
  { label: '1–2 m', color: '#4292c6' },
  { label: '> 2 m', color: '#08519c' },
] as const;

export interface CorridorProps {
  depthClass: number;
  widthM: number;
  /** Line width in pixels at zoom 0; MapLibre scales it by 2^zoom. */
  px0: number;
}

export interface SyntheticFlood {
  stream: Feature<MultiLineString>;
  depth: FeatureCollection<MultiLineString, CorridorProps>;
}

const N = 160;
const EARTH_M_PER_PX_Z0 = 156543.03;

function inRing(pt: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Point-in-polygon for GeoJSON Polygon / MultiPolygon (holes respected). */
export function insideOutline(pt: Position, outline: Polygon | MultiPolygon): boolean {
  const polys = outline.type === 'Polygon' ? [outline.coordinates] : outline.coordinates;
  return polys.some(([outer, ...holes]) => inRing(pt, outer) && !holes.some((h) => inRing(pt, h)));
}

/** Split a line into the runs of points that fall inside the outline. */
export function clipLine(line: Position[], outline?: Polygon | MultiPolygon): Position[][] {
  if (!outline) return [line];
  const parts: Position[][] = [];
  let cur: Position[] = [];
  for (const p of line) {
    if (insideOutline(p, outline)) cur.push(p);
    else if (cur.length) { if (cur.length > 1) parts.push(cur); cur = []; }
  }
  if (cur.length > 1) parts.push(cur);
  return parts;
}

/**
 * Deterministic for a watershed + key; `intensity` widens the corridors.
 * Pass the watershed outline to keep the river inside it.
 */
export function syntheticFlood(
  area: Area, key: string, intensity = 1, outline?: Polygon | MultiPolygon,
): SyntheticFlood {
  const [w, s, e, n] = area.bbox;
  const h = unitHash(`${area.huc8}|${key}`);
  const midLat = (s + n) / 2;
  const height = n - s;
  const amp = height * (0.08 + 0.06 * h);
  const phase = h * Math.PI * 2;

  const line: Position[] = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const x = w + (e - w) * (0.05 + 0.9 * f);
    const y = midLat
      + amp * Math.sin(phase + f * Math.PI * 2.5)
      + amp * 0.3 * Math.sin(phase * 2 + f * Math.PI * 13);
    line.push([x, y]);
  }
  const parts = clipLine(line, outline);

  const scale = (0.7 + 0.6 * h) * intensity;
  const metresPerPxZ0 = EARTH_M_PER_PX_Z0 * Math.cos((midLat * Math.PI) / 180);
  // Sized from the watershed's height (≈111 km per degree), wider than a real
  // floodplain, so the bands read at watershed zoom whatever its size.
  const heightM = height * 111_000;
  const features = [0.12, 0.06, 0.022].map((frac, depthClass) => {
    const widthM = Math.round(heightM * frac * scale);
    return {
      type: 'Feature' as const,
      properties: { depthClass, widthM, px0: widthM / metresPerPxZ0 },
      geometry: { type: 'MultiLineString' as const, coordinates: parts },
    };
  });

  return {
    stream: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: parts } },
    depth: { type: 'FeatureCollection', features },
  };
}

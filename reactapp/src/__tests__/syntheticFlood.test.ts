import { describe, expect, it } from 'vitest';
import type { Polygon } from 'geojson';
import { clipLine, insideOutline, syntheticFlood } from '../lib/syntheticFlood';
import { DEMO_AREAS } from '../sim/seed';

const area = DEMO_AREAS[0];
const [w, s, e, n] = area.bbox;

/** A square covering the west half of the watershed's bounding box. */
function westHalf(): Polygon {
  const mid = (w + e) / 2;
  return { type: 'Polygon', coordinates: [[[w, s], [mid, s], [mid, n], [w, n], [w, s]]] };
}

describe('syntheticFlood', () => {
  it('gives the same layers for the same run key', () => {
    expect(syntheticFlood(area, 'run-1')).toEqual(syntheticFlood(area, 'run-1'));
  });

  it('returns three corridors, widest first, inside the watershed extent', () => {
    const { depth } = syntheticFlood(area, 'run-1');
    expect(depth.features.map((f) => f.properties.depthClass)).toEqual([0, 1, 2]);
    const widths = depth.features.map((f) => f.properties.widthM);
    expect(widths[0]).toBeGreaterThan(widths[1]);
    expect(widths[1]).toBeGreaterThan(widths[2]);
    for (const [x, y] of depth.features[0].geometry.coordinates.flat()) {
      expect(x).toBeGreaterThanOrEqual(w);
      expect(x).toBeLessThanOrEqual(e);
      expect(y).toBeGreaterThanOrEqual(s);
      expect(y).toBeLessThanOrEqual(n);
    }
  });

  it('keeps the river inside the outline it is given', () => {
    const outline = westHalf();
    const { stream } = syntheticFlood(area, 'run-1', 1, outline);
    const pts = stream.geometry.coordinates.flat();
    expect(pts.length).toBeGreaterThan(0);
    expect(pts.every((p) => insideOutline(p, outline))).toBe(true);
  });
});

describe('clipLine', () => {
  const square: Polygon = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] };

  it('splits a line into the parts inside the polygon', () => {
    const line = [[1, 5], [2, 5], [12, 5], [13, 5], [8, 5], [9, 5]];
    expect(clipLine(line, square)).toEqual([[[1, 5], [2, 5]], [[8, 5], [9, 5]]]);
  });

  it('returns the whole line when there is no outline', () => {
    const line = [[1, 5], [20, 5]];
    expect(clipLine(line)).toEqual([line]);
  });
});

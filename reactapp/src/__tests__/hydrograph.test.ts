import { describe, expect, it } from 'vitest';
import { flowAt, peakOf, syntheticHydrograph } from '../lib/hydrograph';
import { clampDate } from '../sim/catalog';

describe('syntheticHydrograph', () => {
  it('is deterministic for the same watershed and date', () => {
    expect(syntheticHydrograph('12100201', '2025-07-04', 3710)).toEqual(
      syntheticHydrograph('12100201', '2025-07-04', 3710),
    );
  });

  it('covers seven days hourly with the peak in the middle two days', () => {
    const pts = syntheticHydrograph('12100201', '2025-07-04', 3710);
    expect(pts).toHaveLength(7 * 24 + 1);
    const peak = peakOf(pts);
    const centre = Date.parse('2025-07-04T12:00:00Z');
    expect(Math.abs(peak.t - centre)).toBeLessThanOrEqual(18 * 3_600_000);
  });

  it('flowAt returns the nearest point', () => {
    const pts = syntheticHydrograph('07080209', '2020-01-01', 4366);
    expect(flowAt(pts, pts[5].t + 1000)).toBe(pts[5]);
  });
});

describe('clampDate', () => {
  const range = { min: '2020-01-01', max: '2020-12-31' };
  it.each([
    ['2019-06-01', '2020-01-01'],
    ['2020-06-01', '2020-06-01'],
    ['2021-06-01', '2020-12-31'],
  ])('clamps %s to %s', (input, expected) => {
    expect(clampDate(input, range)).toBe(expected);
  });
});

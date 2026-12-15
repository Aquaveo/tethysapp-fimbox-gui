// The Advanced panel's rules, checked against the real FIMbox export.
import { describe, expect, it } from 'vitest';
import {
  FIMBOX_SETTINGS, changesAreaBuild, cleanOverrides, coerce, humanize, lookup,
} from '../fimbox/settings';

const minDepth = lookup('FimGenerator.min_depth_m')!.field;
const dropLakes = lookup('FimGenerator.drop_lakes')!.field;

describe('the FIMbox export', () => {
  it('has the terrain, calibration and flood map stages, with a version', () => {
    expect(FIMBOX_SETTINGS.fimboxVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(new Set(FIMBOX_SETTINGS.groups.map((g) => g.stage))).toEqual(new Set(['terrain', 'calibration', 'floodmap']));
  });
});

describe('coerce', () => {
  it.each([
    ['0.05', 0.05],
    [' 0.1 ', 0.1],
  ])('reads %j as %s', (input, expected) => {
    expect(coerce(minDepth, input)).toBe(expected);
  });

  it.each([['abc'], [''], ['-1']])('rejects %j for a non-negative number', (input) => {
    expect(coerce(minDepth, input)).toHaveProperty('error');
  });

  it('rejects a fraction for an int setting', () => {
    expect(coerce(lookup('CalibrationConfig.ai_strm_order')!.field, '4.5')).toHaveProperty('error');
  });

  it('takes booleans for bool settings', () => {
    expect(coerce(dropLakes, false)).toBe(false);
  });
});

describe('cleanOverrides', () => {
  it('drops unknown keys, invalid values and values equal to the default', () => {
    expect(cleanOverrides({
      'FimGenerator.min_depth_m': 0.1,
      'FimGenerator.drop_lakes': true,
      'Nope.field': 3,
      'CreateHAND.slope_min': 'abc',
    })).toEqual({ 'FimGenerator.min_depth_m': 0.1 });
  });
});

describe('changesAreaBuild', () => {
  it('is true for terrain or calibration settings and false for flood map ones', () => {
    expect(changesAreaBuild({ 'CreateHAND.stage_max_m': 30 })).toBe(true);
    expect(changesAreaBuild({ 'CalibrationConfig.bathymetry_adjust': false })).toBe(true);
    expect(changesAreaBuild({ 'FimGenerator.min_depth_m': 0.1 })).toBe(false);
  });
});

describe('humanize', () => {
  it('turns a FIMbox field name into a label with its unit', () => {
    expect(humanize('max_split_distance_m')).toBe('Max split distance (m)');
    expect(humanize('drop_lakes')).toBe('Drop lakes');
  });
});

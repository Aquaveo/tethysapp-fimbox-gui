// reactapp/src/fimbox/settings.ts — FIMbox's own settings, exported from its
// source by scripts/export_fimbox_settings.py into settings.json. The Advanced
// panel is generated from this, so it stays in step with FIMbox releases
// (design plan §6.4). Re-run the script after upgrading FIMbox.
import raw from './settings.json';

export type SettingType = 'bool' | 'int' | 'float' | 'str';
export type SettingValue = boolean | number | string;
export type Stage = 'terrain' | 'calibration' | 'floodmap';

export interface SettingField {
  name: string;
  type: SettingType;
  default: SettingValue;
  annotation: string;
  help: string;
}

export interface SettingGroup {
  stage: Stage;
  label: string;
  class: string;
  module: string;
  fields: SettingField[];
}

export interface SettingsExport {
  fimboxVersion: string;
  fimboxCommit: string | null;
  groups: SettingGroup[];
}

export const FIMBOX_SETTINGS = raw as SettingsExport;

/** Overrides are keyed "Class.field", e.g. "FimGenerator.min_depth_m". */
export const settingKey = (g: SettingGroup, f: SettingField) => `${g.class}.${f.name}`;

const BY_KEY = new Map<string, { group: SettingGroup; field: SettingField }>(
  FIMBOX_SETTINGS.groups.flatMap((g) => g.fields.map((f) => [settingKey(g, f), { group: g, field: f }] as const)),
);

export function lookup(key: string) {
  return BY_KEY.get(key);
}

/** "max_split_distance_m" → "Max split distance (m)". */
export function humanize(name: string): string {
  const unit = name.match(/_(m|km|mm)$/)?.[1];
  const words = (unit ? name.slice(0, -unit.length - 1) : name).replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1) + (unit ? ` (${unit})` : '');
}

/**
 * Turn what the user typed into a value of the field's type.
 * Returns an error message instead when it doesn't fit.
 */
export function coerce(field: SettingField, input: string | boolean): SettingValue | { error: string } {
  if (field.type === 'bool') {
    if (typeof input === 'boolean') return input;
    return { error: 'Expected on or off' };
  }
  const text = String(input).trim();
  if (field.type === 'str') return text === '' ? { error: 'Can’t be empty' } : text;
  if (text === '') return { error: 'Enter a number' };
  const n = Number(text);
  if (!Number.isFinite(n)) return { error: 'Enter a number' };
  if (field.type === 'int' && !Number.isInteger(n)) return { error: 'Enter a whole number' };
  if (n < 0 && typeof field.default === 'number' && field.default >= 0) return { error: 'Can’t be negative' };
  return n;
}

/** Keep only values that differ from FIMbox's defaults and are known settings. */
export function cleanOverrides(overrides: Record<string, unknown>): Record<string, SettingValue> {
  const out: Record<string, SettingValue> = {};
  for (const [key, value] of Object.entries(overrides)) {
    const hit = lookup(key);
    if (!hit) continue;
    const v = coerce(hit.field, value as string | boolean);
    if (typeof v === 'object' || v === hit.field.default) continue;
    out[key] = v;
  }
  return out;
}

/** True when any override changes the area build (stages 1–4), which makes it private (§6.1). */
export function changesAreaBuild(overrides: Record<string, SettingValue>): boolean {
  return Object.keys(overrides).some((k) => {
    const stage = lookup(k)?.group.stage;
    return stage === 'terrain' || stage === 'calibration';
  });
}

/** FIMbox keeps Manning's n in CreateHAND, i.e. in the terrain stage. */
export const MANNINGS_N_KEY = 'CreateHAND.mannings_n';

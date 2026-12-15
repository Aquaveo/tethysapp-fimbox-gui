// reactapp/src/components/AdvancedSettings.tsx — the Advanced panel, generated
// from FIMbox's own settings classes (fimbox/settings.json). Shows FIMbox's
// names and defaults; keeps only the values the user changed.
import { useState } from 'react';
import {
  FIMBOX_SETTINGS, MANNINGS_N_KEY, changesAreaBuild, coerce, humanize, settingKey,
  type SettingField, type SettingValue,
} from '../fimbox/settings';

interface Props {
  overrides: Record<string, SettingValue>;
  onChange: (next: Record<string, SettingValue>) => void;
}

const STAGE_NOTE = {
  terrain: 'Part of the area build: changing these makes a private build.',
  calibration: 'Part of the area build: changing these makes a private build.',
  floodmap: 'Per run: safe to change.',
} as const;

export default function AdvancedSettings({ overrides, onChange }: Props) {
  // Text being typed, per key, so a half-typed number isn't thrown away.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const s = FIMBOX_SETTINGS;
  const total = s.groups.reduce((n, g) => n + g.fields.length, 0);

  function set(key: string, field: SettingField, input: string | boolean) {
    if (typeof input === 'string') setDrafts((d) => ({ ...d, [key]: input }));
    const v = coerce(field, input);
    if (typeof v === 'object') {
      setErrors((e) => ({ ...e, [key]: v.error }));
      return;
    }
    setErrors(({ [key]: _gone, ...rest }) => rest);
    const { [key]: _old, ...rest } = overrides;
    onChange(v === field.default ? rest : { ...rest, [key]: v });
  }

  function reset() {
    setDrafts({});
    setErrors({});
    onChange({});
  }

  const changed = Object.keys(overrides).length;

  return (
    <div className="adv">
      <p className="muted small">
        Generated from FIMbox {s.fimboxVersion}{s.fimboxCommit ? ` (commit ${s.fimboxCommit})` : ''}: {total} settings
        read from its source, with FIMbox’s own names and defaults. Paths and worker settings are left out.
      </p>
      {changesAreaBuild(overrides) && (
        <div className="adv-warn">
          You changed a terrain or calibration setting, so this run makes its own <strong>private area build</strong>.
          It isn’t shared, takes longer and counts more against your quota (§6.1).
        </div>
      )}
      {s.groups.map((g) => (
        <details key={g.class} className="adv-group" open={g.stage === 'floodmap'}>
          <summary>
            <span>{g.label}</span>
            <code>{g.class}</code>
            <span className="muted small">{g.fields.length} settings</span>
          </summary>
          <p className="muted small">{STAGE_NOTE[g.stage]} Source: <code>{g.module}</code></p>
          <div className="adv-fields">
            {g.fields.map((f) => {
              const key = settingKey(g, f);
              if (key === MANNINGS_N_KEY) {
                return (
                  <div key={key} className="adv-field">
                    <span className="adv-name">{humanize(f.name)} <code>{f.name}</code></span>
                    <span className="muted small">Set under Basic options.</span>
                  </div>
                );
              }
              const value = key in overrides ? overrides[key] : f.default;
              const isChanged = key in overrides;
              const id = `adv-${key.replace('.', '-')}`;
              return (
                <div key={key} className={'adv-field' + (isChanged ? ' is-changed' : '')}>
                  <label htmlFor={id} className="adv-name">
                    {humanize(f.name)} <code>{f.name}</code>
                  </label>
                  {f.type === 'bool' ? (
                    <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => set(key, f, e.target.checked)} />
                  ) : (
                    <input
                      id={id}
                      className="txt adv-input"
                      inputMode={f.type === 'str' ? 'text' : 'decimal'}
                      value={drafts[key] ?? String(value)}
                      onChange={(e) => set(key, f, e.target.value)}
                      aria-invalid={Boolean(errors[key])}
                    />
                  )}
                  <span className="adv-meta small">
                    {errors[key]
                      ? <span className="error">{errors[key]}</span>
                      : <span className="muted">Default {String(f.default)}{f.help ? ` · ${f.help}` : ''}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </details>
      ))}
      {changed > 0 && (
        <button type="button" className="button-secondary small" onClick={reset}>
          Reset {changed} change{changed === 1 ? '' : 's'} to FIMbox defaults
        </button>
      )}
    </div>
  );
}

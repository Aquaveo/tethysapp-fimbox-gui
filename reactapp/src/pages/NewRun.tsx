// reactapp/src/pages/NewRun.tsx — the three-step New run wizard (design plan
// §4.2): Area → Flow and time → Options and confirm. ?area=<huc8> preselects a
// watershed; ?from=<run id> copies a past run ("Run again").
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, useFimbox } from '../api/client';
import type { FlowSourceId, NewRunRequest, RunOptions } from '../api/types';
import AreaMap from '../components/AreaMap';
import Hydrograph from '../components/Hydrograph';
import { AreaChip } from '../components/StatusChip';
import { syntheticHydrograph, peakOf, flowAt } from '../lib/hydrograph';
import { DEFAULT_OPTIONS, FLOW_SOURCES, FLOW_SOURCE_LABEL, clampDate } from '../sim/catalog';
import AdvancedSettings from '../components/AdvancedSettings';
import { MANNINGS_N_KEY, changesAreaBuild, cleanOverrides, lookup } from '../fimbox/settings';

const STEPS = ['Area', 'Flow and time', 'Options and confirm'];

/** Past floods to try on an area FIMbox really runs (all inside the NWM retrospective). */
const REAL_EVENTS = [
  { label: 'Hurricane Floyd', date: '1999-09-17' },
  { label: 'Hurricane Matthew', date: '2016-10-09' },
  { label: 'Hurricane Florence', date: '2018-09-16' },
];
const TODAY = new Date();

function parseImported(text: string): Partial<NewRunRequest> {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const out: Partial<NewRunRequest> = {};
  if (typeof raw.huc8 === 'string' && /^\d{8}$/.test(raw.huc8)) out.huc8 = raw.huc8;
  if (typeof raw.source === 'string' && FLOW_SOURCES.some((s) => s.id === raw.source)) out.source = raw.source as FlowSourceId;
  if (typeof raw.datetime === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw.datetime)) out.datetime = raw.datetime.slice(0, 16);
  const o = raw.options as Partial<RunOptions> | undefined;
  if (o && typeof o === 'object') {
    out.options = {
      outputs: { extent: o.outputs?.extent !== false, depth: o.outputs?.depth !== false },
      manningsN: typeof o.manningsN === 'number' && o.manningsN > 0 && o.manningsN < 1 ? o.manningsN : DEFAULT_OPTIONS.manningsN,
      femaComparison: o.femaComparison === true,
      // Unknown keys, bad values and values equal to FIMbox's defaults are dropped.
      advanced: o.advanced && typeof o.advanced === 'object' ? cleanOverrides(o.advanced) : {},
    };
  }
  return out;
}

const FIMBOX_MANNINGS_N = Number(lookup(MANNINGS_N_KEY)?.field.default ?? DEFAULT_OPTIONS.manningsN);

/** A run makes a private area build when it changes any terrain-stage setting (§6.1). */
function makesPrivateBuild(o: RunOptions): boolean {
  return o.manningsN !== FIMBOX_MANNINGS_N || changesAreaBuild(o.advanced);
}

export default function NewRun() {
  const { areas, runs } = useFimbox();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const from = runs.find((r) => String(r.id) === params.get('from'));

  const [step, setStep] = useState(from ? 1 : 0);
  const [huc8, setHuc8] = useState<string | undefined>(from?.huc8 ?? params.get('area') ?? undefined);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<FlowSourceId>(from?.source ?? 'nwm_retro');
  const [date, setDate] = useState(from?.datetime.slice(0, 10) ?? '2018-10-16');
  const [time, setTime] = useState<number | undefined>(from ? Date.parse(`${from.datetime}Z`) : undefined);
  const [options, setOptions] = useState<RunOptions>(from?.options ?? DEFAULT_OPTIONS);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const area = areas.find((a) => a.huc8 === huc8);
  // Built on this machine: runs here really run FIMbox (NWM Retrospective only).
  const realArea = !!area?.realRuns;
  const src = FLOW_SOURCES.find((s) => s.id === source)!;
  const range = src.range(TODAY);
  const flows = useMemo(
    () => (area ? syntheticHydrograph(area.huc8, date, area.areaKm2) : []),
    [area, date],
  );
  const pickedT = time ?? (flows.length ? peakOf(flows).t : undefined);
  const picked = pickedT !== undefined && flows.length ? flowAt(flows, pickedT) : undefined;
  const datetime = picked && !realArea ? new Date(picked.t).toISOString().slice(0, 16) : `${date}T12:00`;

  const filtered = areas.filter((a) => {
    const q = query.trim().toLowerCase();
    return !q || a.name.toLowerCase().includes(q) || a.huc8.includes(q) || a.state.toLowerCase() === q;
  });

  const request: NewRunRequest | null = huc8 ? { huc8, source, datetime, options, privateBuild: makesPrivateBuild(options) } : null;
  // Real runs use the area as built and FIMbox's defaults; any override would be ignored.
  const blockedForReal = realArea && (!!request?.privateBuild || Object.keys(options.advanced).length > 0);
  const canNext = step === 0 ? !!area
    : step === 1 ? (realArea ? source === 'nwm_retro' : !!picked)
    : !!request && (options.outputs.extent || options.outputs.depth) && !blockedForReal;

  function chooseSource(id: FlowSourceId) {
    setSource(id);
    setDate((d) => clampDate(d, FLOW_SOURCES.find((s) => s.id === id)!.range(TODAY)));
    setTime(undefined);
  }

  function exportConfig() {
    if (!request) return;
    const blob = new Blob([JSON.stringify({ fimboxWebConfig: 1, ...request }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fimbox-run-${request.huc8}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importConfig(file: File) {
    try {
      const cfg = parseImported(await file.text());
      if (cfg.huc8 && !areas.some((a) => a.huc8 === cfg.huc8)) {
        setMessage(`HUC8 ${cfg.huc8} isn’t one of the demo areas; kept your current area.`);
        delete cfg.huc8;
      } else setMessage('Configuration imported.');
      if (cfg.huc8) setHuc8(cfg.huc8);
      if (cfg.source) setSource(cfg.source);
      if (cfg.datetime) { setDate(cfg.datetime.slice(0, 10)); setTime(Date.parse(`${cfg.datetime}Z`)); }
      if (cfg.options) setOptions(cfg.options);
    } catch {
      setMessage('That file isn’t a valid FIMbox run configuration (JSON).');
    }
  }

  async function submit() {
    if (!request) return;
    setSubmitting(true);
    try {
      const run = await api.createRun(request);
      navigate(`/runs/${run.id}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not start the run.');
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">New run{from ? ` · copy of run #${from.id}` : ''}</div>
          <h2 className="h2">{STEPS[step]}</h2>
        </div>
        <ol className="stepper" aria-label="Wizard steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'is-current' : i < step ? 'is-done' : ''}>
              <button type="button" disabled={i > step} onClick={() => setStep(i)}>
                <span className="stepper-n">{i + 1}</span>{s}
              </button>
            </li>
          ))}
        </ol>
      </div>

      {message && <div className="notice" role="status" onClick={() => setMessage(null)}>{message}</div>}

      {step === 0 && (
        <div className="wizard-grid">
          <section className="card area-list">
            <input
              className="txt"
              placeholder="Search by name, HUC8 code or state"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search watersheds"
            />
            <p className="muted small">The demo has five watersheds. The real app covers every U.S. HUC8.</p>
            {filtered.map((a) => (
              <button
                key={a.huc8}
                type="button"
                className={'area-item' + (a.huc8 === huc8 ? ' is-selected' : '')}
                onClick={() => setHuc8(a.huc8)}
              >
                <span><strong>{a.name}</strong>, {a.state}<br /><span className="muted small">HUC8 {a.huc8} · {a.areaKm2.toLocaleString()} km²</span></span>
                <AreaChip status={a.status} />
              </button>
            ))}
            {area && (
              <div className={`area-explain area-explain-${area.status}`}>
                {area.status === 'ready' && realArea && <><strong>Real FIMbox runs.</strong> {area.name} is built on this machine, so your run really runs FIMbox: it fetches National Water Model flows and makes the map, in <strong>under a minute</strong>.</>}
                {area.status === 'ready' && !realArea && <>Terrain for {area.name} is already built and shared. Your run only fetches streamflow and makes the map: <strong>minutes</strong>.</>}
                {area.status === 'not_built' && <>No one has run {area.name} yet. Your first run <strong>builds the terrain</strong> (stages 1–4), which takes longer and counts as an area build in your quota. Later runs here, by anyone, reuse it.</>}
                {area.status === 'building' && <>{area.name} is being built by {area.buildingBy === 'you' ? 'one of your runs' : 'another user'}. Your run <strong>waits</strong> and starts on its own when the build finishes. It won’t fail or build twice.</>}
              </div>
            )}
          </section>
          <section className="card map-card">
            <AreaMap areas={areas} selected={huc8} onSelect={setHuc8} focus={huc8} className="map-tall" />
          </section>
        </div>
      )}

      {step === 1 && area && (
        <div className="wizard-grid">
          <section className="card">
            <h3 className="h3">Flow source</h3>
            <div className="source-list">
              {FLOW_SOURCES.map((s) => (
                <label key={s.id} className={'source-item' + (s.id === source ? ' is-selected' : '')}>
                  <input type="radio" name="source" checked={s.id === source} disabled={realArea && s.id !== 'nwm_retro'}
                    onChange={() => chooseSource(s.id)} />
                  <span><strong>{s.label}</strong><br /><span className="muted small">{s.blurb}</span></span>
                </label>
              ))}
            </div>
            {realArea && <p className="muted small">Real runs use NWM Retrospective for now; the other sources stay in the demo.</p>}
            <label className="field">
              <span>Date</span>
              <input
                type="date"
                className="txt"
                value={date}
                min={range.min}
                max={range.max}
                onChange={(e) => { if (e.target.value) { setDate(clampDate(e.target.value, range)); setTime(undefined); } }}
              />
              <span className="muted small">{src.label} covers {range.min} to {range.max}.</span>
            </label>
          </section>
          {realArea ? (
            <section className="card">
              <h3 className="h3">Pick the flood to map</h3>
              <p>FIMbox fetches the hourly NWM flows for <strong>three days either side of {date}</strong> and maps the
                highest flow in that window.</p>
              <p className="muted small">Or start from a known flood on the Neuse:</p>
              <div className="row">
                {REAL_EVENTS.map((e) => (
                  <button key={e.date} type="button" className={e.date === date ? 'button-primary small' : 'button-secondary small'}
                    onClick={() => { setDate(e.date); setTime(undefined); }}>
                    {e.label} ({e.date.slice(0, 4)})
                  </button>
                ))}
              </div>
              <p className="muted small">You’ll see the real flows and the exact peak time on the results page.</p>
            </section>
          ) : (
          <section className="card">
            <h3 className="h3">Pick the time to map</h3>
            <p className="muted small">Flows at the outlet of {area.name} around {date}. Click the chart to choose a time; it starts at the peak.</p>
            <Hydrograph points={flows} selected={pickedT} onPick={setTime} />
            {picked && (
              <p>Mapping <strong>{new Date(picked.t).toISOString().slice(0, 16).replace('T', ' ')} UTC</strong>, flow <strong>{picked.q} m³/s</strong>.</p>
            )}
            <p className="muted small">Demo flows are synthetic. Phase 1 reads them from {src.label}.</p>
          </section>
          )}
        </div>
      )}

      {step === 2 && area && request && (
        <div className="wizard-grid">
          <section className="card">
            <h3 className="h3">Basic options</h3>
            <fieldset className="field">
              <legend>Outputs</legend>
              <label className="check"><input type="checkbox" checked={options.outputs.extent}
                onChange={(e) => setOptions({ ...options, outputs: { ...options.outputs, extent: e.target.checked } })} /> Flood extent</label>
              <label className="check"><input type="checkbox" checked={options.outputs.depth}
                onChange={(e) => setOptions({ ...options, outputs: { ...options.outputs, depth: e.target.checked } })} /> Flood depth</label>
              {!options.outputs.extent && !options.outputs.depth && <span className="error small">Choose at least one output.</span>}
            </fieldset>
            <label className="field">
              <span>Manning’s <i>n</i> (channel roughness)</span>
              <input type="number" className="txt" step={0.005} min={0.01} max={0.2} value={options.manningsN}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 0.01 && v <= 0.2) setOptions({ ...options, manningsN: v });
                }} />
              <span className="muted small">
                FIMbox reads this as <code>CreateHAND.mannings_n</code> (default {FIMBOX_MANNINGS_N}), part of the terrain stage.
                {options.manningsN !== FIMBOX_MANNINGS_N && <strong> Changing it makes a private area build.</strong>}
              </span>
            </label>
            <label className="check"><input type="checkbox" checked={options.femaComparison}
              onChange={(e) => setOptions({ ...options, femaComparison: e.target.checked })} /> Compare with FEMA flood zones</label>

            <details className="advanced" open={Object.keys(options.advanced).length > 0}>
              <summary>Advanced settings (power users){Object.keys(options.advanced).length > 0 && ` · ${Object.keys(options.advanced).length} changed`}</summary>
              <AdvancedSettings overrides={options.advanced} onChange={(advanced) => setOptions({ ...options, advanced })} />
            </details>

            <div className="row">
              <button type="button" className="button-secondary" onClick={exportConfig}>Export configuration</button>
              <button type="button" className="button-secondary" onClick={() => fileInput.current?.click()}>Import…</button>
              <input ref={fileInput} type="file" accept="application/json,.json" hidden
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void importConfig(f); e.target.value = ''; }} />
            </div>
            {blockedForReal && (
              <div className="notice notice-error">
                <strong>Can’t run this for real yet.</strong> Real runs on {area.name} use the area as built and FIMbox’s
                default settings. Set Manning’s <i>n</i> and the advanced settings back to their defaults to run it.
              </div>
            )}
          </section>
          <section className="card summary">
            <h3 className="h3">Summary</h3>
            <dl>
              <dt>Area</dt><dd>{area.name}, {area.state} · HUC8 {area.huc8} <AreaChip status={area.status} /></dd>
              <dt>Flow</dt><dd>{FLOW_SOURCE_LABEL[source]} · {realArea ? `peak within ±3 days of ${date}` : `${datetime.replace('T', ' ')} UTC`}</dd>
              <dt>Outputs</dt><dd>{[options.outputs.extent && 'Extent', options.outputs.depth && 'Depth'].filter(Boolean).join(' + ')}{options.femaComparison ? ' · FEMA comparison' : ''}</dd>
              <dt>Manning’s n</dt><dd>{options.manningsN}</dd>
              <dt>FIMbox settings</dt>
              <dd>
                {Object.keys(options.advanced).length === 0 ? 'FIMbox defaults' : (
                  <ul className="overrides">
                    {Object.entries(options.advanced).map(([k, v]) => (
                      <li key={k}><code>{k}</code> = {String(v)} <span className="muted small">(default {String(lookup(k)?.field.default)})</span></li>
                    ))}
                  </ul>
                )}
              </dd>
              <dt>Estimated time</dt>
              <dd>{realArea && !blockedForReal ? 'Under a minute: a real FIMbox run on this machine (area already built). Real runs always make extent and depth.'
                : makesPrivateBuild(options) ? 'Longer: makes a private area build for these terrain settings'
                : area.status === 'ready' ? 'A few minutes (area already built)' : area.status === 'building' ? 'Waits for the area build, then a few minutes' : 'Longer: includes the area build'}
                <div className="muted small">Placeholder until the Phase 0 benchmark. The demo runs sped up.</div></dd>
              <dt>Quota</dt><dd>17 of 20 runs left this month <span className="muted small">(demo)</span></dd>
            </dl>
          </section>
        </div>
      )}

      <div className="wizard-foot">
        <button type="button" className="button-secondary" onClick={() => (step ? setStep(step - 1) : navigate('/'))}>
          {step ? 'Back' : 'Cancel'}
        </button>
        {step < 2 ? (
          <button type="button" className="button-primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Next</button>
        ) : (
          <button type="button" className="button-primary" disabled={!canNext || submitting} onClick={() => void submit()}>Start run</button>
        )}
      </div>
    </div>
  );
}

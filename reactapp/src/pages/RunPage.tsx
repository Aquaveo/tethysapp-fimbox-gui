// reactapp/src/pages/RunPage.tsx — one run: live progress while it runs
// (design plan §4.3), results once it is done (§4.4).
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, useFimbox } from '../api/client';
import type { MultiPolygon, Polygon } from 'geojson';
import type { Area, Run } from '../api/types';
import AreaMap from '../components/AreaMap';
import Hydrograph from '../components/Hydrograph';
import StatusChip from '../components/StatusChip';
import { syntheticHydrograph } from '../lib/hydrograph';
import { DEPTH_CLASSES, syntheticFlood } from '../lib/syntheticFlood';
import { DEMO_STAGE_MS, FLOW_SOURCE_LABEL, REAL_STAGE_MS, STAGES } from '../sim/catalog';
import { runsForReal } from '../sim/realJob';

function useNow(intervalMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function Progress({ run, area }: { run: Run; area: Area }) {
  const live = run.status === 'running' || run.status === 'building';
  const now = useNow(200, live);
  const real = runsForReal(area, run);
  const stageMs = real ? REAL_STAGE_MS : DEMO_STAGE_MS;
  return (
    <>
      {run.status === 'waiting' && (
        <div className="notice notice-wait">
          <strong>Waiting for the area to finish building.</strong> {area.name} is being built by{' '}
          {area.buildingBy === 'you' ? 'another of your runs' : 'another user'}. This run starts on its own when that build is done,
          and reuses it instead of building again.
        </div>
      )}
      {run.privateBuild && (
        <div className="notice">
          <strong>Private area build.</strong> This run changes FIMbox terrain settings, so it builds its own terrain
          instead of reusing the shared build for {area.name}. The shared build is left untouched.
        </div>
      )}
      {run.status === 'failed' && (
        <div className="notice notice-error">
          <div><strong>This run failed.</strong> {run.error}</div>
          <button type="button" className="button-primary" onClick={() => void api.retryRun(run.id)}>Retry</button>
        </div>
      )}
      <section className="card">
        <ol className="stages">
          {STAGES.map((s) => {
            const st = run.stages.find((x) => x.key === s.key)!;
            const pct = st.state === 'running' && st.startedAt !== undefined
              ? Math.min(95, Math.round(((now - st.startedAt) / stageMs[s.key]) * 100))
              : st.state === 'done' ? 100 : 0;
            return (
              <li key={s.key} className={`stage stage-${st.state}`}>
                <div className="stage-top">
                  <span className="stage-icon" aria-hidden="true">
                    {st.state === 'done' ? '✓' : st.state === 'failed' ? '✕' : st.state === 'skipped' ? '↷' : st.state === 'running' ? '●' : '○'}
                  </span>
                  <strong>{s.label}</strong>
                </div>
                <div className="stage-bar"><span style={{ width: `${st.state === 'skipped' ? 100 : pct}%` }} /></div>
                <div className="muted small">
                  {st.state === 'skipped' && 'Skipped: reuses the shared area build'}
                  {st.state === 'running' && (real && st.startedAt !== undefined
                    ? `Running · ${Math.max(0, Math.round((now - st.startedAt) / 1000))} s`
                    : `${pct}%`)}
                  {st.state === 'done' && 'Done'}
                  {st.state === 'failed' && 'Failed'}
                  {st.state === 'pending' && (run.status === 'waiting' && s.areaBuild ? 'Built by the other run' : 'Not started')}
                </div>
              </li>
            );
          })}
        </ol>
        {real ? (
          <p className="muted small">
            <strong>This run is real.</strong> FIMbox is fetching National Water Model flows for the days around your date
            and mapping the peak, on this machine. It usually takes under a minute; FIMbox’s own log is below.
          </p>
        ) : (
          <p className="muted small">
            You can leave this page. You’ll get an email and an in-app notice when the run finishes. (Demo stages run in seconds.)
          </p>
        )}
      </section>
      <details className="card log" open={real}>
        <summary>Log ({run.log.length} lines, from FIMbox’s processing.log)</summary>
        <pre>{run.log.map((l) => `${clock(l.at)}  ${l.text}`).join('\n')}</pre>
      </details>
    </>
  );
}

function Results({ run, area }: { run: Run; area: Area }) {
  const [opacity, setOpacity] = useState(0.8);
  const [showDepth, setShowDepth] = useState(true);
  const [showStream, setShowStream] = useState(true);
  // Clip the synthetic river to the real watershed outline once it loads.
  const [outline, setOutline] = useState<Polygon | MultiPolygon | undefined>();
  useEffect(() => {
    let cancelled = false;
    api.areaGeometry(area.huc8).then((f) => {
      const g = f.geometry;
      if (!cancelled && (g.type === 'Polygon' || g.type === 'MultiPolygon')) setOutline(g);
    });
    return () => { cancelled = true; };
  }, [area.huc8]);
  // A run with real FIMbox output shows it; every other run gets the made-up flood.
  const real = run.result;
  const flood = useMemo(
    () => real ? null : syntheticFlood(area, `${run.id}|${run.datetime}`, 0.7 + (run.stats?.floodedKm2 ?? 50) / area.areaKm2 * 10, outline),
    [real, area, run.id, run.datetime, run.stats?.floodedKm2, outline],
  );
  const flows = useMemo(
    () => real ? real.flows : syntheticHydrograph(area.huc8, run.datetime.slice(0, 10), area.areaKm2),
    [real, area.huc8, area.areaKm2, run.datetime],
  );

  function downloadReport() {
    const report = {
      run: run.id,
      area: { huc8: area.huc8, name: area.name },
      flow: { source: FLOW_SOURCE_LABEL[run.source], datetime: run.datetime },
      options: run.options,
      stats: run.stats,
      versions: { fimbox: real ? real.fimboxVersion : '0.1.14 (pinned per deployment)', app: 'demo' },
      dataSources: real
        ? ['USGS 3DEP', 'NWM hydrofabric', FLOW_SOURCE_LABEL[run.source]]
        : ['USGS 3DEP', 'NHDPlus', FLOW_SOURCE_LABEL[run.source], 'FEMA NFHL'],
      note: real
        ? `Real FIMbox output; flow is the peak on NWM reach ${real.reach}.`
        : 'Demo report: values are simulated.',
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fimbox-run-${run.id}-report.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="results-grid">
      <section className="card map-card">
        <AreaMap
          areas={[area]}
          focus={area.huc8}
          flood={flood}
          floodImage={real?.floodImage}
          streams={real?.streams}
          floodOpacity={opacity}
          showDepth={showDepth}
          showStream={showStream}
          className="map-results"
        />
        {real ? (
          <p className="muted small">
            <strong>Real FIMbox {real.fimboxVersion} output</strong>: flood depth for the National Water Model’s peak flow
            on reach {real.reach}, at 10 m. It is shown as a picture for now, so clicking doesn’t give the depth;
            Phase 1 serves FIMbox’s rasters from GeoServer.
          </p>
        ) : (
          <p className="muted small">Click the flood to see the depth there. The flood layer is simulated for the demo; Phase 1 shows FIMbox’s rasters from GeoServer.</p>
        )}
      </section>
      <aside className="results-side">
        <section className="card">
          <h3 className="h3">Layers</h3>
          <label className="check"><input type="checkbox" checked={showDepth} onChange={(e) => setShowDepth(e.target.checked)} /> Flood depth</label>
          <label className="check"><input type="checkbox" checked={showStream} onChange={(e) => setShowStream(e.target.checked)} /> Stream network</label>
          <label className="field">
            <span>Transparency</span>
            <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
          </label>
          <div className="legend-inline">
            {DEPTH_CLASSES.map((c) => <span key={c.label}><i className="sw" style={{ background: c.color }} />{c.label}</span>)}
          </div>
        </section>
        <section className="card">
          <h3 className="h3">Summary</h3>
          <div className="stats">
            <div><span className="stat-n">{run.stats?.floodedKm2}</span><span className="muted small">km² flooded</span></div>
            <div><span className="stat-n">{run.stats?.maxDepthM}</span><span className="muted small">m max depth</span></div>
            <div><span className="stat-n">{run.stats?.peakFlowCms}</span><span className="muted small">m³/s mapped flow</span></div>
          </div>
          <Hydrograph points={flows} selected={Date.parse(`${run.datetime}Z`)} />
        </section>
        <section className="card">
          <h3 className="h3">Download</h3>
          <div className="downloads">
            {real && (
              <>
                <a className="button-secondary small" href={real.downloads.extent} download={`fimbox-run-${run.id}-extent.tif`}>Flood extent (GeoTIFF)</a>
                <a className="button-secondary small" href={real.downloads.depth} download={`fimbox-run-${run.id}-depth-mm.tif`}>Flood depth, mm (GeoTIFF)</a>
              </>
            )}
            {[...(real ? [] : ['Flood extent (GeoTIFF)', 'Flood depth (GeoTIFF)']), 'Streams (GeoPackage)', 'Everything (zip)'].map((d) => (
              <button key={d} type="button" className="button-secondary small" disabled title="Available once runs are real (Phase 1)">{d}</button>
            ))}
            <button type="button" className="button-secondary small" onClick={downloadReport}>Run report (JSON)</button>
          </div>
        </section>
        <Link className="button-primary block" to={`/new?from=${run.id}`}>Run again with a new date or source</Link>
      </aside>
    </div>
  );
}

export default function RunPage() {
  const { runId } = useParams();
  const { runs, areas } = useFimbox();
  const run = runs.find((r) => String(r.id) === runId);
  const area = run && areas.find((a) => a.huc8 === run.huc8);

  if (!run || !area) {
    return (
      <div className="page">
        <h2 className="h2">Run not found</h2>
        <p>The demo resets when the page reloads. <Link to="/">Back to my runs</Link></p>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Run #{run.id}{run.result && ' · real FIMbox output'}</div>
          <h2 className="h2">{area.name} · {FLOW_SOURCE_LABEL[run.source]} · {run.datetime.replace('T', ' ')}</h2>
        </div>
        <StatusChip status={run.status} />
      </div>
      {run.status === 'succeeded' ? <Results run={run} area={area} /> : <Progress run={run} area={area} />}
    </div>
  );
}

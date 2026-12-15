// reactapp/src/pages/Home.tsx — "My runs" (design plan §4.1): the run list and
// a map of which areas are ready, building or not built yet.
import { Link, useNavigate } from 'react-router-dom';
import { api, useFimbox } from '../api/client';
import AreaMap from '../components/AreaMap';
import StatusChip, { AREA_STATUS_COLOR, AREA_STATUS_LABEL } from '../components/StatusChip';
import { FLOW_SOURCE_LABEL } from '../sim/catalog';
import type { AreaStatus } from '../api/types';

function ago(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export default function Home() {
  const { runs, areas } = useFimbox();
  const navigate = useNavigate();
  const areaName = (huc8: string) => areas.find((a) => a.huc8 === huc8)?.name ?? huc8;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">My runs</div>
          <h2 className="h2">Flood maps you’ve made</h2>
        </div>
        <Link to="/new" className="button-primary">+ New run</Link>
      </div>

      <div className="home-grid">
        <section className="card">
          <table className="runs-table">
            <thead>
              <tr><th>#</th><th>Area</th><th>Flow source</th><th>Date</th><th>Status</th><th>Created</th><th /></tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} onClick={() => navigate(`/runs/${r.id}`)} className="clickable">
                  <td>{r.id}</td>
                  <td>
                    <strong>{areaName(r.huc8)}</strong>
                    <div className="muted small">HUC8 {r.huc8}</div>
                  </td>
                  <td>{FLOW_SOURCE_LABEL[r.source]}</td>
                  <td>{r.datetime.replace('T', ' ')}</td>
                  <td><StatusChip status={r.status} /></td>
                  <td className="muted">{ago(r.createdAt)}</td>
                  <td className="row-actions">
                    {r.status === 'failed' ? (
                      <button
                        type="button"
                        className="button-secondary small"
                        onClick={(e) => { e.stopPropagation(); void api.retryRun(r.id); }}
                      >
                        Retry
                      </button>
                    ) : (
                      <Link to={`/runs/${r.id}`} onClick={(e) => e.stopPropagation()}>Open</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {runs.some((r) => r.status === 'failed') && (
            <p className="muted small">
              {runs.filter((r) => r.status === 'failed').map((r) => (
                <span key={r.id}>Run #{r.id}: {r.error} </span>
              ))}
            </p>
          )}
        </section>

        <section className="card map-card">
          <div className="card-head">
            <h3 className="h3">Areas</h3>
            <div className="legend-inline">
              {(['ready', 'building', 'not_built'] as AreaStatus[]).map((s) => (
                <span key={s}><i className="sw" style={{ background: AREA_STATUS_COLOR[s] }} />{AREA_STATUS_LABEL[s]}</span>
              ))}
            </div>
          </div>
          <AreaMap
            areas={areas}
            onSelect={(huc8) => navigate(`/new?area=${huc8}`)}
            className="map-tall"
          />
          <p className="muted small">
            Terrain for a <strong>Ready</strong> area is already built and shared, so runs there take minutes.
            Other areas need an area build on their first run. Click an area to start a run there.
          </p>
        </section>
      </div>
    </div>
  );
}

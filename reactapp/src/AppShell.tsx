// reactapp/src/AppShell.tsx — the FIM-family workspace: branded header and
// footer, a left nav with the user's recent runs, and the active page.
import { NavLink, Outlet } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import StatusChip from './components/StatusChip';
import { useFimbox } from './api/client';
import { FLOW_SOURCE_LABEL } from './sim/catalog';
import './AppShell.css';

/** Set by the Tethys page (templates/fimbox_gui/index.html); absent in the Vite dev server. */
const portalUser = (() => {
  const data = document.getElementById('root')?.dataset;
  return data?.username ? { name: data.username, logoutUrl: data.logoutUrl } : undefined;
})();

export default function AppShell() {
  const { runs, areas } = useFimbox();
  const areaName = (huc8: string) => areas.find((a) => a.huc8 === huc8)?.name ?? huc8;

  return (
    <div className="wk-app">
      <Header />
      <div className="wk-body">
        <nav className="wk-nav" aria-label="Primary">
          <NavLink to="/new" className="wk-new-btn">
            <span aria-hidden="true">+</span> New run
          </NavLink>
          <NavLink to="/" end className={({ isActive }) => 'wk-nav-item' + (isActive ? ' is-active' : '')}>
            My runs
          </NavLink>
          <div className="wk-nav-sec">Recent runs</div>
          <div className="wk-runs">
            {runs.slice(0, 6).map((r) => (
              <NavLink
                key={r.id}
                to={`/runs/${r.id}`}
                className={({ isActive }) => 'wk-run' + (isActive ? ' is-active' : '')}
              >
                <strong>{areaName(r.huc8)}</strong>
                <span className="wk-run-meta">
                  {FLOW_SOURCE_LABEL[r.source]} · {r.datetime.slice(0, 10)}
                </span>
                <span className="wk-run-meta">
                  <StatusChip status={r.status} />
                  <span>#{r.id}</span>
                </span>
              </NavLink>
            ))}
          </div>
          <div className="wk-nav-foot">
            {portalUser ? (
              <>
                Signed in as <strong>{portalUser.name}</strong>
                {portalUser.logoutUrl && <a className="wk-nav-signout" href={portalUser.logoutUrl}>Sign out</a>}
              </>
            ) : (
              <>
                Signed in as <strong>demo-user</strong> via HydroShare
                <span className="wk-nav-signout">(demo, no real sign-in)</span>
              </>
            )}
          </div>
        </nav>
        <main className="wk-detail">
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}

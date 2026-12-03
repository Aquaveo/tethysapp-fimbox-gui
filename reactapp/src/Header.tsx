// reactapp/src/Header.tsx — FIM-family header over the Header-HQ banner. The
// logo is a placeholder until FIMbox has one.
import { Link } from 'react-router-dom';
import { IS_DEMO } from './api/client';

const GUIDE_URL = 'https://github.com/Aquaveo/tethysapp-fimbox-gui/blob/main/docs/design-plan.md';

function PlaceholderLogo() {
  return (
    <svg className="wk-brand-mark" viewBox="0 0 40 40" role="img" aria-label="FIMbox logo (placeholder)">
      <rect x="1.5" y="1.5" width="37" height="37" rx="8" fill="#bfe3f2" stroke="#1d5a8c" strokeWidth="2" />
      <path d="M2 24 q6 -5 12 0 t12 0 t12 0 V31 a7 7 0 0 1 -7 7 H9 a7 7 0 0 1 -7 -7 Z" fill="#3d8fd1" />
      <path d="M2 24 q6 -5 12 0 t12 0 t12 0" fill="none" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

export default function Header() {
  return (
    <header className="wk-header">
      <Link className="wk-brand" to="/">
        <PlaceholderLogo />
        <span>
          <h1 className="wk-title">FIMbox</h1>
          <p className="wk-tagline">Build flood inundation maps for any U.S. watershed, from your browser</p>
        </span>
      </Link>
      <nav className="wk-header-actions">
        {IS_DEMO && (
          <span
            className="wk-demo-badge"
            title="Clickable demo: watershed outlines are real (USGS WBD); runs, timings and flood maps are simulated"
          >
            Demo
          </span>
        )}
        <a className="wk-doc-pill" href={GUIDE_URL} target="_blank" rel="noreferrer">
          Design plan
        </a>
      </nav>
    </header>
  );
}

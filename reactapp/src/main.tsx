// reactapp/src/main.tsx — SPA entry point: mounts the router into #root.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import 'maplibre-gl/dist/maplibre-gl.css';
import { router } from './router';
import './index.css';
import './pages/pages.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

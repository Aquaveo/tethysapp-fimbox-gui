// reactapp/src/router.tsx — client-side routes. Served under /apps/fimbox-gui/
// in production (Tethys's catch-all returns index.html for any sub-path) and at
// / in dev, as in FIMsim GUI.
import { createBrowserRouter } from 'react-router-dom';
import AppShell from './AppShell';
import Home from './pages/Home';
import NewRun from './pages/NewRun';
import RunPage from './pages/RunPage';

const basename = import.meta.env.PROD ? '/apps/fimbox-gui' : '/';

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <AppShell />,
      children: [
        { index: true, element: <Home /> },
        { path: 'new', element: <NewRun /> },
        { path: 'runs/:runId', element: <RunPage /> },
      ],
    },
  ],
  { basename },
);

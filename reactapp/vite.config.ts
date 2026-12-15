// reactapp/vite.config.ts — same layout as FIMsim GUI's: in production Tethys
// serves the built bundle from the app's public/frontend/ folder; in dev a small
// plugin serves the app's public/ images so the family chrome renders without a
// running Tethys portal.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import fs from 'fs';

const DIRNAME = import.meta.dirname;
const PUBLIC_DIR = path.resolve(DIRNAME, '../tethysapp/fimbox_gui/public');
const STATIC_PREFIX = '/static/fimbox_gui/';

function serveTethysStatics(): Plugin {
  const types: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.css': 'text/css',
    '.js': 'text/javascript',
  };
  return {
    name: 'serve-tethys-statics',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith(STATIC_PREFIX)) return next();
        const rel = decodeURIComponent(req.url.slice(STATIC_PREFIX.length).split('?')[0]);
        const file = path.normalize(path.join(PUBLIC_DIR, rel));
        // Refuse anything that escapes public/ (../ tricks).
        if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          return next();
        }
        res.setHeader('Content-Type', types[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Where built assets are served from (Tethys statics), not the app's route
  // prefix; see FIMsim GUI's vite.config.ts for why the two must differ.
  base: mode === 'production' ? `${STATIC_PREFIX}frontend/` : '/',
  plugins: [react(), serveTethysStatics()],
  build: {
    outDir: path.resolve(PUBLIC_DIR, 'frontend'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'main.js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: (assetInfo) =>
          assetInfo.name?.endsWith('.css') ? 'main.css' : 'assets/[name][extname]',
      },
    },
  },
  resolve: {
    alias: { '@': path.resolve(DIRNAME, 'src') },
  },
}));

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function gitValue(args: string[]) {
  try {
    return execFileSync('git', args, {encoding: 'utf8'}).trim();
  } catch {
    return 'unavailable';
  }
}

export default defineConfig(({mode}) => {
  const isQaBuild = loadEnv(mode, process.cwd(), '').VITE_QA_MODE === 'true';
  const qaBuildMetadata = isQaBuild ? {
    sha: gitValue(['rev-parse', '--short=8', 'HEAD']),
    worktree: gitValue(['status', '--porcelain']).length === 0 ? 'CLEAN' : 'WIP',
    builtAtUtc: new Date().toISOString(),
    id: randomUUID(),
  } : null;

  return {
    define: {
      __AVELIZA_QA_BUILD__: JSON.stringify(qaBuildMetadata),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Minimal app-shell only (section 31/32 of the offline checkpoint):
      // caches the built JS/CSS/HTML/fonts/icons so Aveliza can reopen
      // without a network connection after at least one prior online visit.
      // Deliberately does NOT cache Supabase API responses - operational
      // data lives in IndexedDB (src/features/offline), never in the
      // service worker cache.
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: [],
        manifest: false,
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: '/index.html',
          // Never intercept Supabase requests - the service worker only
          // ever serves the static app shell, exactly per section 32.
          navigateFallbackDenylist: [/^\/rest\//, /supabase\.co/],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

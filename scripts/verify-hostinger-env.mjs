import { loadEnv } from 'vite';
import { validateHostingerConfig } from './hostinger-config.mjs';

const env = loadEnv('production', process.cwd(), 'VITE_');
const errors = validateHostingerConfig(env);

if (errors.length) {
  console.error('[Hostinger] Build blocked:');
  for (const error of errors) console.error('  - ' + error);
  console.error('Configure .env.production.local (git-ignored) or CI environment variables and try again.');
  process.exitCode = 1;
} else {
  console.log('[Hostinger] Preflight OK: Supabase authentication and PostHog are configured.');
}

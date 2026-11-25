import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { loadEnv } from 'vite';

const dist = path.resolve('dist');
const env = loadEnv('production', process.cwd(), 'VITE_');
const token = env.VITE_POSTHOG_PROJECT_TOKEN?.trim();
const host = env.VITE_POSTHOG_HOST?.trim().replace(/\/$/, '');

async function main() {
  const html = await readFile(path.join(dist, 'index.html'), 'utf8');
  const assetsDir = path.join(dist, 'assets');
  const assetNames = await readdir(assetsDir);
  const jsNames = assetNames.filter((name) => name.endsWith('.js'));
  const cssNames = assetNames.filter((name) => name.endsWith('.css'));

  if (!jsNames.length || !cssNames.length || !html.includes('/assets/')) {
    throw new Error('Vite assets or HTML references are missing.');
  }

  await stat(path.join(dist, '.htaccess'));
  if (!token || !host) throw new Error('PostHog variables are missing.');

  let tokenFound = false;
  let hostFound = false;
  for (const name of jsNames) {
    const content = await readFile(path.join(assetsDir, name), 'utf8');
    tokenFound ||= content.includes(token);
    hostFound ||= content.includes(host);
  }

  if (!tokenFound || !hostFound) {
    throw new Error('PostHog configuration was not embedded into the generated JavaScript.');
  }
  console.log('[Hostinger] Verified: JS/CSS assets, SPA .htaccess and embedded PostHog settings.');
}

main().catch((error) => {
  console.error('[Hostinger] Build verification failed: ' + error.message);
  process.exitCode = 1;
});

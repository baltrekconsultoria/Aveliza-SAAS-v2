import assert from 'node:assert/strict';
import test from 'node:test';
import { validateHostingerConfig } from './hostinger-config.mjs';

const valid = {
  VITE_SUPABASE_URL: 'https://tvwjtuotawpamkgtiote.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example_public_key',
  VITE_AUTH_MODE: 'supabase',
  VITE_POSTHOG_PROJECT_TOKEN: 'phc_example123',
  VITE_POSTHOG_HOST: 'https://us.i.posthog.com',
};

test('valid production configuration passes', () => {
  assert.deepEqual(validateHostingerConfig(valid), []);
});

test('empty PostHog config blocks production package', () => {
  const errors = validateHostingerConfig({ ...valid, VITE_POSTHOG_PROJECT_TOKEN: '', VITE_POSTHOG_HOST: '' });
  assert.ok(errors.some((message) => message.includes('VITE_POSTHOG_PROJECT_TOKEN')));
  assert.ok(errors.some((message) => message.includes('VITE_POSTHOG_HOST')));
});

test('mock authentication is blocked', () => {
  assert.match(validateHostingerConfig({ ...valid, VITE_AUTH_MODE: 'mock' }).join(' '), /VITE_AUTH_MODE/);
});

test('PostHog region/host mismatch is blocked', () => {
  assert.match(validateHostingerConfig({ ...valid, VITE_POSTHOG_HOST: 'https://eu.i.posthog.com' }).join(' '), /VITE_POSTHOG_HOST/);
});

test('a secret Supabase key is blocked', () => {
  assert.match(validateHostingerConfig({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_bad' }).join(' '), /VITE_SUPABASE_PUBLISHABLE_KEY/);
});

test('placeholder token is blocked', () => {
  assert.match(validateHostingerConfig({ ...valid, VITE_POSTHOG_PROJECT_TOKEN: 'YOUR_TOKEN' }).join(' '), /VITE_POSTHOG_PROJECT_TOKEN/);
});

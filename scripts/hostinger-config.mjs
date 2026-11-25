const PLACEHOLDER = /^(?:your[\s_-]|tu[\s_-]|replace|reemplazar|changeme|example|placeholder|<|\[)/i;

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateHostingerConfig(env) {
  const errors = [];
  const required = [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_POSTHOG_PROJECT_TOKEN',
    'VITE_POSTHOG_HOST',
  ];

  for (const name of required) {
    const value = clean(env[name]);
    if (!value || PLACEHOLDER.test(value)) {
      errors.push(name + ' is missing or is a placeholder.');
    }
  }

  if (clean(env.VITE_AUTH_MODE) !== 'supabase') {
    errors.push('VITE_AUTH_MODE must be supabase for Hostinger production.');
  }

  const supabaseUrl = clean(env.VITE_SUPABASE_URL);
  if (supabaseUrl && !PLACEHOLDER.test(supabaseUrl)) {
    try {
      const parsed = new URL(supabaseUrl);
      if (parsed.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname) || parsed.pathname !== '/' || parsed.search || parsed.hash) {
        errors.push('VITE_SUPABASE_URL must be an HTTPS Supabase project origin.');
      }
    } catch {
      errors.push('VITE_SUPABASE_URL is not a valid URL.');
    }
  }

  const publishableKey = clean(env.VITE_SUPABASE_PUBLISHABLE_KEY);
  if (publishableKey && !PLACEHOLDER.test(publishableKey) && !/^(?:sb_publishable_|eyJ)/.test(publishableKey)) {
    errors.push('VITE_SUPABASE_PUBLISHABLE_KEY must be a client publishable/anon key, never a secret key.');
  }

  const posthogToken = clean(env.VITE_POSTHOG_PROJECT_TOKEN);
  if (posthogToken && !PLACEHOLDER.test(posthogToken) && !/^phc_[A-Za-z0-9]+$/.test(posthogToken)) {
    errors.push('VITE_POSTHOG_PROJECT_TOKEN must be a PostHog project token (phc_...).');
  }

  const posthogHost = clean(env.VITE_POSTHOG_HOST).replace(/\/$/, '');
  if (posthogHost && !PLACEHOLDER.test(posthogHost) && posthogHost !== 'https://us.i.posthog.com') {
    errors.push('VITE_POSTHOG_HOST must be https://us.i.posthog.com for this PostHog US project.');
  }

  return errors;
}

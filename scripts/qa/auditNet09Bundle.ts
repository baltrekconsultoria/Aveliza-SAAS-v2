import { normalizePath, type Plugin } from 'vite';

// Runs on the generated module graph, including the connected build profile.
export function auditNet09Bundle(): Plugin {
  return {
    name: 'net09-no-demo-auth-audit',
    generateBundle(_options, bundle) {
      const modules = Object.values(bundle).flatMap(item => item.type === 'chunk' ? Object.keys(item.modules) : []).map(normalizePath);
      if (!modules.some(id => id.includes('net09-mock-auth-disabled'))) this.error('NET09_MOCK_AUTH_BARRIER_MISSING');
      if (modules.some(id => /\/src\/.*(?:MockAuthAdapter|qaDemo|fixtures?)\//i.test(id) || /\/src\/.*MockAuthAdapter\.[jt]sx?$/.test(id))) this.error('NET09_DEMO_MODULE_INCLUDED');
      this.warn('NET09_NO_DEMO_AUTH_MODULE_PASS');
    },
  };
}

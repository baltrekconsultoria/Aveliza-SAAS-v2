import { mergeConfig } from 'vite';
import synthetic from './net09-f5a-vite.config';
import { auditNet09Bundle } from './auditNet09Bundle';

// Synthetic loopback origin only. Never use this configuration for a hosted build.
export default mergeConfig(synthetic, {
  base: '/net09/',
  plugins: [auditNet09Bundle()],
  build: { outDir: 'dist/net09-d32b1-synthetic', emptyOutDir: true },
});

import { mergeConfig } from 'vite';
import net09 from './vite.t1-local.config';

// Standalone NET-09 entry, isolated under its own asset prefix.
export default mergeConfig(net09, {
  base: '/net09/',
  build: { outDir: 'dist/net09-integrated', emptyOutDir: true },
});

import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// This public evaluation build has no connection to the local QA bridge.
export default defineConfig({
  plugins:[{
    name:'exclude-local-qa-bridge',
    enforce:'pre',
    resolveId(source, importer) {
      if (source === './F56QaPanel' && importer?.replaceAll('\\', '/').endsWith('/src/f2Live22Demo/main.tsx')) return '\0f56-web-no-bridge';
    },
    load(id) {
      if (id === '\0f56-web-no-bridge') return 'export function F56QaPanel(){return null;}';
    },
  },react(),tailwindcss()],
  build:{emptyOutDir:false,rollupOptions:{input:'f2-live22-demo.html'}},
});

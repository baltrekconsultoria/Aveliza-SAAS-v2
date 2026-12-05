import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
// Separate local build: no authenticated or commercial data sources are imported.
export default defineConfig({plugins:[react()],build:{outDir:'dist/f2-live22-demo',emptyOutDir:false,rollupOptions:{input:'f2-live22-demo.html'}}});
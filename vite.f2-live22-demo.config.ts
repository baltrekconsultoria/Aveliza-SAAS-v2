import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// Separate local build: no authenticated or commercial data sources are imported.
export default defineConfig({plugins:[react(),tailwindcss()],build:{outDir:'dist/f2-live22-demo',emptyOutDir:false,rollupOptions:{input:'f2-live22-demo.html'}}});
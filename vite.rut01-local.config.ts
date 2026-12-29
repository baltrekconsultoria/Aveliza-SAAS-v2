import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// AVZ-RUT-01: compilación local del reparto móvil (sin Supabase, sin red, sin credenciales). Servir con `npx vite --config vite.rut01-local.config.ts`.
export default defineConfig({plugins:[react(),tailwindcss()],publicDir:false,build:{outDir:'dist/rut01-local',emptyOutDir:true,rollupOptions:{input:'rut01-mobile.html'}}});

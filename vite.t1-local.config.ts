import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// Entrada local aislada: sin PWA, analítica o shell de la aplicación normal.
export default defineConfig({define:{'import.meta.env.VITE_T1_EPHEMERAL_SESSION':JSON.stringify('true')},plugins:[react(),tailwindcss()],publicDir:false,build:{outDir:'dist/t1-local',emptyOutDir:true,rollupOptions:{input:'t1-read-local.html'}}});

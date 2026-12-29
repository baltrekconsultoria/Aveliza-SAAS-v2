import {defineConfig,type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// El build aislado no incorpora identidades ni adaptador de autenticación de demostración.
const noMockAuth:Plugin={name:'net09-no-mock-auth',enforce:'pre',resolveId(source,importer){if(source==='./MockAuthAdapter'&&importer?.replaceAll('\\','/').endsWith('/features/auth/AuthProvider.tsx'))return '\0net09-mock-auth-disabled'},load(id){if(id==='\0net09-mock-auth-disabled')return `export class MockAuthAdapter { constructor(){ throw new Error('MOCK_AUTH_DISABLED') } }`}};
// Entrada local aislada: sin PWA, analítica o shell de la aplicación normal.
export default defineConfig({define:{'import.meta.env.VITE_T1_EPHEMERAL_SESSION':JSON.stringify('true')},plugins:[noMockAuth,react(),tailwindcss()],publicDir:false,build:{outDir:'dist/t1-local',emptyOutDir:true,rollupOptions:{input:'t1-read-local.html'}}});

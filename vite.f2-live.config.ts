import { mergeConfig, type Plugin } from 'vite';
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import net09 from './vite.t1-local.config';

// Keep the NET-09 mock-auth barrier and session policy; do not alter QA isolation.
const audit: Plugin = {name:'f2-live-audit', generateBundle(_, bundle) {
 const modules=Object.values(bundle).flatMap(x=>x.type==='chunk'?Object.keys(x.modules):[]).map(x=>x.replaceAll('\\','/'));
 if (modules.some(x=>x.includes('/src/f2Live22Demo/') || x.includes('/src/qaPersistence/planningBatchQaTransport.ts') || x.includes('/labs/f2-live32a-conciliation/')) || !modules.some(x=>x.includes('net09-mock-auth-disabled')) || modules.some(x=>/\/src\/.*(?:MockAuthAdapter\.[jt]sx?$|\.qa\.[jt]sx?$|\/qaDemo\/.*\.[jt]sx?$|\/f2Live22Demo\/.*\.[jt]sx?$)/i.test(x))) this.error('F2_LIVE_UNSAFE_MODULE');
 this.emitFile({type:'asset',fileName:'_headers',source:`/*\n  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self';${process.env.VITE_F2_DELIVERY==='true'?" img-src 'self' blob:;":''} connect-src https://tvwjtuotawpamkgtiote.supabase.co${process.env.VITE_F2_PHYSICAL_SCALE==='1'?' http://127.0.0.1:18768':''}; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n\n/\n  Cache-Control: no-store\n\n/index.html\n  Cache-Control: no-store\n`});
 // Icono de la pestaña como archivo propio del mismo origen (no se incrusta como data:, que la CSP default-src 'self' bloquearía).
 this.emitFile({type:'asset',fileName:'favicon.svg',source:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0f172a"/><path d="M8 24 16 7l8 17h-4.2L16 15.5 12.2 24z" fill="#38bdf8"/></svg>'});
 this.emitFile({type:'asset',fileName:'_redirects',source:'/forgot-password /index.html 200\n/reset-password /index.html 200\n'});
}, writeBundle({dir}) {if(dir) renameSync(join(dir,'f2-live.html'),join(dir,'index.html'));}};
export default mergeConfig(net09,{base:'/',plugins:[audit],build:{outDir:'dist/f2-live',emptyOutDir:false,rollupOptions:{input:'f2-live.html'}}});

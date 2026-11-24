import { defineConfig, normalizePath, type Plugin } from 'vite';
import {renameSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { hasSourceChanges, statusPathspec } from './scripts/qa/build-status.mjs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
const trainingEnabled=process.env.QA_CONNECTED_TRAINING==='1';
const trainingKey=trainingEnabled?(process.env.QA_TRAINING_PUBLISHABLE_KEY??''):'';
if(trainingEnabled&&!/^sb_publishable_[A-Za-z0-9_-]+$/.test(trainingKey))throw Error('QA_CONNECTED_TRAINING requires a publishable key');
const trainingEntry:Plugin={name:'qa-connected-training-entry',resolveId(id){if(id==='virtual:qa-connected-training')return '\0virtual:qa-connected-training';},load(id){if(id!=='\0virtual:qa-connected-training')return;return trainingEnabled?'export const trainingEnabled=true; export { WarehouseT2ConnectedTraining } from "/src/qaDemo/WarehouseT2ConnectedTraining.tsx"':'export const trainingEnabled=false; export function WarehouseT2ConnectedTraining(){return null}';}};
const isolation:Plugin={name:'qa-isolation-audit',generateBundle(_options,bundle){this.emitFile({type:'asset',fileName:'build-info.json',source:JSON.stringify(metadata)});const modules=Object.values(bundle).flatMap(item=>item.type==='chunk'?Object.keys(item.modules):[]);const root=normalizePath(process.cwd())+'/';const forbidden=modules.filter(id=>/supabase|sharepoint|graph|AppRouter|AuthProvider|repository|analytics|posthog/i.test(id.startsWith(root)?id.slice(root.length):id));if(forbidden.length) this.error(`Forbidden QA modules: ${forbidden.join(', ')}`);const unexpected=modules.filter(id=>id.includes('/node_modules/')&&!/\/node_modules\/(react|react-dom|scheduler|lucide-react)\//.test(id));if(unexpected.length)this.error(`Unreviewed dependency modules: ${unexpected.join(', ')}`);this.warn('QA-WEB-01 PASS: AppRouter absent from emitted graph');this.warn('QA-WEB-02 PASS: Supabase absent from emitted graph');this.warn('QA-WEB-03 PASS: Graph, SharePoint, RPC and repositories absent from emitted graph');const projectModules=modules.filter(id=>id.includes('/src/')&&!id.includes('/node_modules/'));for(const id of projectModules){if(trainingEnabled&&normalizePath(id)===root+'src/qaDemo/trainingTransport.ts')continue;if(/\.(ts|tsx|js|jsx)$/.test(id)){const code=readFileSync(id,'utf8');if(/\b(fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|sendBeacon)\b|serviceWorker|import\.meta\.env|\bimport\s*\(/.test(code))this.error(`Forbidden QA operation in ${id}`)}}this.warn(`QA isolation audited: ${modules.length} modules`); this.warn(modules.filter(id=>id.includes('/src/')).join(' | '));},writeBundle({dir}){if(dir) renameSync(join(dir,'qa-demo.html'),join(dir,'index.html'))}};
const git = (...args:string[]) => execFileSync('git', args, {encoding:'utf8'}).trim();
const metadata = { commit: git('rev-parse','--short=12','HEAD'), builtAt: new Date().toISOString(), buildId: randomUUID(), dirty: hasSourceChanges(git('status','--porcelain','--untracked-files=all','--',...statusPathspec)) };
const dispatchExperimentEnabled = process.env.QA_DISPATCH_EXPERIMENT === '1';
const dispatchB3BEntry: Plugin = {
  name: 'qa-dispatch-b3b-entry',
  resolveId(id) {
    if (id === 'virtual:qa-dispatch-b3b') return '\0virtual:qa-dispatch-b3b';
  },
  load(id) {
    if (id !== '\0virtual:qa-dispatch-b3b') return;
    return dispatchExperimentEnabled
      ? 'export { WarehouseT2B3BExperiment } from "/src/qaDemo/WarehouseT2B3BExperiment.tsx"'
      : 'export function WarehouseT2B3BExperiment() { return null }';
  },
};
export default defineConfig({cacheDir:'.vite-qa',define:{
  __QA_TRAINING_PUBLISHABLE_KEY__:JSON.stringify(trainingKey),
  __QA_BUILD__:JSON.stringify(metadata),
  __QA_DISPATCH_EXPERIMENT__:JSON.stringify(dispatchExperimentEnabled),
},envDir:"src/qaDemo",publicDir:false,plugins:[react(),tailwindcss(),dispatchB3BEntry,trainingEntry,isolation],base:'/',build:{
  outDir:trainingEnabled ? 'dist-qa-connected' : dispatchExperimentEnabled ? 'dist/dispatch-b3a-enabled' : 'dist-qa-standalone',
  emptyOutDir:true,sourcemap:false,rollupOptions:{input:'qa-demo.html'},
}});

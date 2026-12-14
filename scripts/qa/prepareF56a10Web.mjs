import {readFile,writeFile,readdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';

const root=resolve(process.argv[2] ?? '');
if(!process.argv[2]) throw Error('Indique el directorio aislado del build web');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim();
if(dirty) throw Error('El worktree debe estar limpio para vincular el paquete al SHA');
const assets=await readdir(join(root,'assets'));
if(assets.length!==2 || !assets.some(x=>x.endsWith('.js')) || !assets.some(x=>x.endsWith('.css'))) throw Error('Assets inesperados');
for(const f of assets){
  const content=await readFile(join(root,'assets',f),'utf8');
  if(/\/__f56qa|f56_planning|service_role|supabase\.co/i.test(content)) throw Error('Contenido conectado o puente QA en el bundle');
}
await copyFile(join(root,'f2-live22-demo.html'),join(root,'index.html'));
await writeFile(join(root,'vercel.json'),JSON.stringify({headers:[{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},{key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}]}]},null,2));
await writeFile(join(root,'.vercelignore'),'f2-live22-demo.html\nMANIFEST.json\n.htaccess\n.vercelignore\n');
const files=['index.html','vercel.json',...assets.map(x=>'assets/'+x)];
const hashes={};for(const f of files) hashes[f]=createHash('sha256').update(await readFile(join(root,f))).digest('hex');
await writeFile(join(root,'MANIFEST.json'),JSON.stringify({sha,kind:'synthetic-evaluation-only',persistence:'none',files:hashes},null,2)+'\n');
console.log('F56A10_WEB_PREFLIGHT_PASS',sha,root);

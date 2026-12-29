// AVZ-RUT-01: IndexedDB real en Edge headless, tres procesos sucesivos sobre el mismo perfil (registro sin red, reapertura, recuperación y sincronización).
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
const edge=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if(!edge){console.log('F2_RUT01_IDB_SKIPPED: no Edge/Chromium available');process.exit(0);}
let waiting=null;
const receive={name:'rut01-result',configureServer(srv){srv.middlewares.use('/__result',(req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{res.end('ok');waiting?.(JSON.parse(body));});});}};
const server=await createServer({server:{port:5189,strictPort:true,host:'127.0.0.1',hmr:false},logLevel:'error',plugins:[receive]});await server.listen();
const profile=mkdtempSync(join(tmpdir(),'rut01-'));const run=Date.now().toString(36);
// Edge puede dejar el navegador vivo en otro proceso: se cierran todos los que usan el perfil temporal de esta ejecución, y ninguno más.
const closeOwn=()=>spawnSync('powershell',['-NoProfile','-Command',`Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -like '*${basename(profile)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],{stdio:'ignore',timeout:30000});
try{
 for(const phase of [1,2,3]){
  // Un proceso de navegador por fase: al terminar se cierra del todo (lo que hace el usuario al cerrar la app).
  const result=await new Promise((resolve,reject)=>{
   waiting=resolve;const timer=setTimeout(()=>reject(new Error('sin resultado en la fase '+phase)),90000);
   const child=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--user-data-dir='+profile,'http://127.0.0.1:5189/scripts/qa/rut01-idb/index.html?phase='+phase+'&run='+run],{stdio:'ignore'});
   waiting=r=>{clearTimeout(timer);spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});closeOwn();setTimeout(()=>resolve(r),1500);};
  });
  assert.equal(result.ok,true,'fase '+phase+' falló: '+JSON.stringify(result.fail));
  console.log('fase '+phase+': '+result.checks.length+' comprobaciones');
 }
 console.log('F2_RUT01_IDB_PASS: real IndexedDB survives closing the browser, keeps photos and per-user databases, recovers interruption and syncs without duplicates');
}finally{closeOwn();await server.close();setTimeout(()=>{try{rmSync(profile,{recursive:true,force:true});}catch{}process.exit(process.exitCode??0);},1500);}

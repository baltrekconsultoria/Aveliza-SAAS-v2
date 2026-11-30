// Local HTTP and headless browser only. No hosted endpoint or real credentials.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {resolve, join, extname, sep} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';

const artifact=process.env.D32B_REVIEW_NAME??'d32b-review-synthetic';
assert.match(artifact,/^d32b-review-synthetic(?:-[a-z0-9-]+)?$/);
const draft=process.env.D32B2_ARTIFACT_NAME;
if(draft)assert.match(draft,/^d32b2-synthetic(?:-[a-z0-9-]+)?$/);
const root=draft?resolve('dist',draft,'site'):resolve('dist',artifact);
const generated=draft?await readFile(join(root,'_headers'),'utf8'):null;
const policy=path=>{const b=generated?.split(/\n\s*\n/).find(x=>x.startsWith(path+'\n'));const v=b?.match(/^\s+Content-Security-Policy:\s*(.+)$/m)?.[1];assert.ok(v,'MISSING_GENERATED_POLICY');return v;};
const p08=draft?policy('/'):"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'";
const p09=draft?policy('/net09/'):"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' http://127.0.0.1:54321; base-uri 'none'; object-src 'none'; frame-ancestors 'none'";
const net09Entries=new Set(['/net09/','/net09/index.html','/net09/t1-read-local.html']);
const reqs=[];
const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const name=pathname==='/'?'/index.html':pathname==='/net09/'?'/net09/index.html':pathname;
  const file=resolve(root,'.'+name); let status=200,content;
  try { if(!file.startsWith(root+sep))throw Error('PATH'); content=await readFile(file); }
  catch { status=404;content=Buffer.from('Not found'); }
  const type=status===404?'text/plain':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json'}[extname(file)]??'application/octet-stream');
  const h={'Content-Type':type,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',...(draft?{'Cache-Control':'no-store'}:{})};
  if(status===200&&['/','/index.html'].includes(pathname)) {h['Content-Security-Policy']=p08;h['Cache-Control']='no-store';}
  if(status===200&&net09Entries.has(pathname)) {h['Content-Security-Policy']=p09;h['Cache-Control']='no-store';}
  reqs.push({pathname,status,type});res.writeHead(status,h).end(content);
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok)); const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'aveliza-d32b1-'));
const edge=process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'/usr/bin/google-chrome';
const browser=spawn(edge,['--headless=new','--disable-background-networking','--disable-sync','--no-first-run','--disable-quic','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const until=async fn=>{let last;for(let i=0;i<160;i++){try{const v=await fn();if(v)return v}catch(e){last=e}await delay(100)}throw last??Error('TIMEOUT');};
let socket; const events=[],errors=[]; let phase='initial';
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const user={id:uid(1),aud:'authenticated',role:'authenticated',email:'qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const token=`${enc({alg:'none',typ:'JWT'})}.${enc({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})}.synthetic`;
const session={access_token:token,refresh_token:'synthetic',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};
try {
  const port=await until(async()=> (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
  const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true})});
  let seq=0;const pending=new Map();
  const cdp=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;pending.set(id,{ok,fail});socket.send(JSON.stringify({id,method,params}));});
  const respond=(requestId,body,status=200)=>cdp('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Headers',value:'*'},{name:'Access-Control-Allow-Methods',value:'GET, POST, OPTIONS'}],body:Buffer.from(JSON.stringify(body)).toString('base64')});
  socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.fail(Error(m.error.message)):p.ok(m.result);return;}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);if(m.method!=='Fetch.requestPaused')return;
    const {requestId,request}=m.params; if(request.url.startsWith(origin+'/')){void cdp('Fetch.continueRequest',{requestId});return;}
    const u=new URL(request.url); events.push({phase,method:request.method,local:u.hostname==='127.0.0.1'&&u.port==='54321',path:u.pathname});
    if(u.hostname!=='127.0.0.1'||u.port!=='54321'){void cdp('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}
    if(request.method==='OPTIONS'){void respond(requestId,{});return;}
    if(u.pathname==='/auth/v1/token'){void respond(requestId,session);return;}
    if(u.pathname==='/auth/v1/user'){void respond(requestId,user);return;}
    if(u.pathname==='/auth/v1/logout'){void respond(requestId,{});return;}
    if(u.pathname==='/rest/v1/profiles'){void respond(requestId,{id:user.id,display_name:'QA',role:'net09_viewer',is_active:true});return;}
    if(u.pathname==='/rest/v1/rpc/t1_ro_routes_by_date_v1'){void respond(requestId,{items:[{id:uid(101),code:'R-SINTETICA',date:'2026-01-01',purchaseCode:'P-SINTETICO',vehicleId:uid(90),vehicleCode:'QA',plate:'QA-000',status:'scheduled',version:1}],limit:20,offset:0,hasMore:false,navigationLimitReached:false});return;}
    void respond(requestId,{message:'synthetic deny'},403);
  });
  await cdp('Network.enable');await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  const evaljs=async(fn,...args)=>{const r=await cdp('Runtime.evaluate',{expression:`(${fn.toString()})(...${JSON.stringify(args)})`,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  const navigate=async path=>{await cdp('Page.navigate',{url:origin+path});await until(()=>evaljs(()=>document.readyState==='complete'));};
  const clean=async()=>evaljs(async()=>({sw:(await navigator.serviceWorker.getRegistrations()).length,cache:(await caches.keys()).length}));
  const blocked=async()=>evaljs(async()=>{let caught=false;const seen=new Promise(r=>document.addEventListener('securitypolicyviolation',e=>{if(e.violatedDirective.startsWith('connect-src'))r(true)},{once:true}));try{await fetch('https://forbidden.invalid/test')}catch{caught=true}return caught && await Promise.race([seen,new Promise(r=>setTimeout(()=>r(false),2000))]);});
  const fill=(sel,value)=>evaljs((sel,value)=>{const e=document.querySelector(sel);if(!e)throw Error('INPUT_MISSING');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));},sel,value);
  const click=text=>evaljs(text=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text);if(!e)throw Error('BUTTON_MISSING');e.click();},text);
  phase='net08';await navigate('/');await until(()=>evaljs(()=>document.body.innerText.includes('Aveliza · Fase 2')));assert.equal(await blocked(),true);assert.deepEqual(await clean(),{sw:0,cache:0});await click('Hoja de despacho QA');await until(()=>evaljs(()=>document.body.innerText.includes('malla de redistribución')));await click('Pesaje HMI');await until(()=>evaljs(()=>!!document.querySelector('[aria-label="Contexto operativo QA"]')));
  await navigate('/');await until(()=>evaljs(()=>document.body.innerText.includes('Aveliza · Fase 2')));
  phase='net09';await navigate('/net09/');await until(()=>evaljs(()=>!!document.querySelector('input[type=email]')));assert.equal(await blocked(),true);assert.deepEqual(await clean(),{sw:0,cache:0});
  await navigate('/net09/');await until(()=>evaljs(()=>!!document.querySelector('input[type=email]')));
  await fill('input[type=email]','qa@example.invalid');await fill('input[type=password]','synthetic-only');await click('Ingresar');
  await until(()=>evaljs(()=>!!document.querySelector('[aria-label="Consulta T1 candidata"]')));
  assert.equal(await evaljs(()=>Object.keys(localStorage).some(k=>k.includes('auth-token'))),false);
  await fill('[aria-label="Fecha de ruta"]','2026-01-01');await click('Consultar rutas');await until(()=>evaljs(()=>document.body.innerText.includes('R-SINTETICA')));
  await evaljs(()=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('R-SINTETICA'));if(!e)throw Error('ROUTE_MISSING');e.click();});await until(()=>evaljs(()=>document.body.innerText.includes('No se muestran datos de reemplazo')));
  await click('Cerrar sesión');await until(()=>evaljs(()=>!!document.querySelector('input[type=email]')));
  phase='return';await navigate('/');await until(()=>evaljs(()=>document.body.innerText.includes('Aveliza · Fase 2')));assert.deepEqual(await clean(),{sw:0,cache:0});
  assert.ok(reqs.some(r=>r.pathname.startsWith('/net09/assets/')&&r.status===200&&r.type.startsWith('text/javascript')));
  assert.ok(reqs.some(r=>r.pathname.startsWith('/net09/assets/')&&r.status===200&&r.type.startsWith('text/css')));
  assert.ok(reqs.some(r=>r.pathname.startsWith('/assets/')&&r.status===200&&r.type.startsWith('text/javascript')));
  assert.ok(reqs.some(r=>r.pathname.startsWith('/assets/')&&r.status===200&&r.type.startsWith('text/css')));
  const missing=await fetch(origin+'/net09/assets/no-existe.js');assert.equal(missing.status,404);assert.match(missing.headers.get('content-type'),/^text\/plain/);if(draft)assert.equal(missing.headers.get('cache-control'),'no-store');const unknown=await fetch(origin+'/net09/no-existe');assert.equal(unknown.status,404);assert.match(unknown.headers.get('content-type'),/^text\/plain/);
  assert.equal(events.filter(e=>e.phase==='net08').length,0);assert.ok(events.some(e=>e.local&&e.path==='/auth/v1/token'));assert.ok(events.every(e=>e.local));assert.deepEqual(errors,[]);
  console.log('D32B1_BROWSER_LOCAL_COEXISTENCE_PASS');
} catch(error) { console.error('D32B1_BROWSER_FAIL',phase,error.message);process.exitCode=1; }
finally {socket?.close();server.close();if(browser.exitCode===null){const exited=new Promise(ok=>browser.once('exit',ok));browser.kill();await exited;}const prefix=resolve(tmpdir())+sep;if(!resolve(profile).startsWith(prefix)||!resolve(profile).slice(prefix.length).startsWith('aveliza-d32b1-'))throw Error('UNSAFE_PROFILE');await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});}

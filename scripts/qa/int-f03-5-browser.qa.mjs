import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join, resolve, sep, extname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const build=resolve('dist-qa-standalone');
const out=resolve('docs/f2/evidencia-int-f03-5-local');
await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'aveliza-int-f03-'));
const csp="connect-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'";
const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=resolve(build,pathname==='/'?'index.html':'.'+pathname);
  if(!file.startsWith(build+sep)) return res.writeHead(404).end();
  try {const data=await readFile(file); const ext=extname(file);res.writeHead(200,{'Content-Type':ext==='.html'?'text/html':ext==='.js'?'text/javascript':ext==='.css'?'text/css':'application/octet-stream','Content-Security-Policy':csp}).end(data);}
  catch {res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
const executable=process.env.QA_CHROME_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser=spawn(executable,['--headless=new','--disable-background-networking','--no-first-run','--disable-sync','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const until=async(fn)=>{let error;for(let i=0;i<100;i++){try{const x=await fn();if(x)return x;}catch(e){error=e;}await delay(100);}throw error??Error('timeout');};
let socket;
try {
  const port=await until(async()=> (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true});});
  let seq=0;const pending=new Map(), requests=[], errors=[], headers=[];
  socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}
    if(m.method==='Network.requestWillBeSent') requests.push({url:m.params.request.url,type:m.params.type,method:m.params.request.method});
    if(m.method==='Network.responseReceived'&&m.params.type==='Document') headers.push(m.params.response.headers);
    if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push('console.error');
  });
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaljs=async(fn,...args)=>{const r=await cdp('Runtime.evaluate',{expression:'('+fn.toString()+')(...'+JSON.stringify(args)+')',returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
  await cdp('Network.enable');await cdp('Runtime.enable');await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`window.__audit=[]; for(const k of ['fetch','WebSocket','EventSource']){const old=window[k];window[k]=function(...a){window.__audit.push(k);return Reflect.construct(old,a)}}; const xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(...a){window.__audit.push('XMLHttpRequest');return xo.apply(this,a)};const beacon=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(...a)=>{window.__audit.push('sendBeacon');return beacon(...a)};for(const k of ['setItem','removeItem','clear']){const old=Storage.prototype[k];Storage.prototype[k]=function(...a){window.__audit.push('Storage.'+k);return old.apply(this,a)}};const io=indexedDB.open.bind(indexedDB);indexedDB.open=(...a)=>{window.__audit.push('indexedDB.open');return io(...a)};`});
  await cdp('Page.navigate',{url:origin+'/'});
  await until(()=>evaljs(()=>document.body?.innerText.includes('Tablero de despacho')));
  const touch=async(selector,text)=>{const point=await evaljs((selector,text)=>{const e=[...document.querySelectorAll(selector)].find(x=>!text||x.textContent.trim()===text);if(!e)throw Error('missing '+(text||selector));e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},selector,text);await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(200);};
  const click=async(text)=>touch('button,summary',text);
  const capture=async(name,selector)=>{await evaljs(sel=>document.querySelector(sel)?.scrollIntoView({block:'start'}),selector);await delay(150);const r=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(out,name+'.png'),Buffer.from(r.data,'base64'));};
  await click('Compras y Balance QA');
  assert.match(await evaljs(()=>document.querySelector('[aria-label="Compras por viaje QA"]').innerText),/viaje-qa-1/);
  await capture('compras','[aria-label="Compras por viaje QA"]');
  await capture('multijaba','[aria-label="Registro multijaba QA"]');
  await evaljs(()=>{const e=document.querySelector('[aria-label="Cantidad a"]');const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(e,'4');e.dispatchEvent(new Event('input',{bubbles:true}));});
  await delay(150);
  assert.match(await evaljs(()=>document.querySelector('[aria-label="Registro multijaba QA"]').innerText),/Total conocido: 4/);
  await click('Guardar borrador QA');
  await evaljs(()=>{const e=document.querySelector('[aria-label="Cantidad a"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'5');e.dispatchEvent(new Event('input',{bubbles:true}));const r=document.querySelector('[aria-label="Motivo de corrección"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,'Reconteo QA');r.dispatchEvent(new Event('input',{bubbles:true}));});
  await delay(150); await click('Guardar borrador QA'); await click('Historial de versiones QA');
  assert.match(await evaljs(()=>document.querySelector('[aria-label="Registro multijaba QA"]').innerText),/Versión 2 · Reemplaza 1 · Reconteo QA/);
  await evaljs(()=>{const e=document.querySelector('[aria-label="Cantidad b"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'6');e.dispatchEvent(new Event('input',{bubbles:true}));const r=document.querySelector('[aria-label="Motivo de corrección"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,'Conteo completo');r.dispatchEvent(new Event('input',{bubbles:true}));});
  await delay(150); await click('Guardar borrador QA');
  await evaljs(()=>{const e=document.querySelector('[aria-label="Conteo independiente QA"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'11');e.dispatchEvent(new Event('input',{bubbles:true}));});
  await delay(150); await click('Confirmar registro QA'); await click('Sí, confirmar QA');
  assert.match(await evaljs(()=>document.querySelector('[aria-label="Registro multijaba QA"]').innerText),/Registro confirmado solo en memoria/);
  assert.equal(await evaljs(()=>[...document.querySelectorAll('[aria-label="Registro multijaba QA"] button')].find(b=>b.textContent.includes('Cerrar recepción')).disabled),true);
  await click('Pesaje HMI');
  await capture('pesaje','[aria-label="Contextos sintéticos de pesaje"]');
  await touch('[aria-label="Seleccionar PC-QA-01, linea-a"]');
  assert.equal(await evaljs(()=>document.querySelector('[aria-label="Seleccionar PC-QA-01, linea-a"]').getAttribute('aria-pressed')),'true');
  await click('Módulos'); await capture('modulos','[aria-label="Contextos sintéticos de pesaje"]');
  await click('Compras y Balance QA');
  assert.equal(await evaljs(()=>document.querySelector('[aria-label="Cantidad a"]').value),'5');
  const state=await evaljs(()=>window.__audit);
  const external=requests.filter(r=>!r.url.startsWith(origin+'/')&&!r.url.startsWith('data:'));
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(state,[]);
  console.log('INT-F03.5 browser QA PASS: capturas, navegación y aislamiento');
} finally {socket?.close();browser.kill();server.close();}

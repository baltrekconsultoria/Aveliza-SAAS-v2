import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join, resolve, sep, extname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const build=resolve(process.env.NET08_STATIC_DIR || 'dist/net08-check');
const out=resolve('docs/f2/evidencia-net08-qa');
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
const browser=spawn(executable,['--headless=new','--disable-background-networking','--no-first-run','--disable-sync','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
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
  await cdp('Page.navigate',{url:origin+'/'});
  await until(()=>evaljs(()=>document.body?.innerText.includes('Tablero de despacho')));
  const touch=async(selector,text)=>{const point=await evaljs((selector,text)=>{const e=[...document.querySelectorAll(selector)].find(x=>!text||x.textContent.trim()===text);if(!e)throw Error('missing '+(text||selector));e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},selector,text);await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(200);};
  const click=async(text)=>touch('button,summary',text);
  const capture=async(name,selector)=>{if(process.env.NET08_NO_CAPTURE==='1')return;await evaljs(sel=>document.querySelector(sel)?.scrollIntoView({block:'start'}),selector);await delay(150);const r=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(out,name+'.png'),Buffer.from(r.data,'base64'));};
  const fill=async(selector,value)=>{await evaljs((selector,value)=>{const e=document.querySelector(selector);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));},selector,value);await delay(120);};
  const body=()=>evaljs(()=>document.body.innerText);
  await click('Compras y Balance QA');
  await fill('[aria-label="Fecha de ruta QA"]','2030-01-15');await click('Consultar rutas');
  assert.match(await body(),/R-SIM-01/);assert.match(await body(),/R-SIM-02/);await capture('01-rutas','[aria-label="Rutas sintéticas QA"]');
  await click('Siguiente');assert.match(await body(),/R-SIM-03/);assert.doesNotMatch(await body(),/R-SIM-01 · PC-SIM-01/);
  await click('Anterior');await click('R-SIM-02 · PC-SIM-02 · QA-002');
  let content=await evaljs(()=>document.querySelector('[aria-label="Compras de ruta sintética QA"]').innerText);assert.match(content,/PC-SIM-02/);assert.match(content,/Producto ficticio 2/);assert.match(content,/Viaje no acreditado/);assert.match(content,/Subtotal programado: No acreditado/);assert.match(content,/0/);await click('Diagnóstico de versiones sintéticas');content=await body();assert.match(content,/Versión comercial no sincronizada/);assert.match(content,/Versión comercial de origen de ruta divergente/);await capture('02-compra','[aria-label="Compras de ruta sintética QA"]');
  await click('Pesaje HMI');const hmi=()=>evaljs(()=>document.querySelector('[aria-label="Contextos sintéticos de pesaje"]').innerText);assert.match(await hmi(),/PC-SIM-02/);assert.match(await hmi(),/QA-002/);assert.match(await hmi(),/Proveedor ficticio 2/);assert.deepEqual(await evaljs(()=>[...document.querySelectorAll('[aria-label="Contextos sintéticos de pesaje"] th')].map(e=>e.textContent)),['Cód.','T. Pedido','Jaba','Ave','Densidad','Placa','Prov.']);await capture('03-hmi','[aria-label="Contextos sintéticos de pesaje"]');await click('Módulos');assert.match(await hmi(),/STOCK ANTERIOR/);await click('Proveedores');
  await click('Compras y Balance QA');await fill('[aria-label="Fecha de ruta QA"]','2030-01-16');assert.equal(await evaljs(()=>!!document.querySelector('[aria-label="Compras de ruta sintética QA"]')),false);await click('Consultar rutas');assert.match(await body(),/No hay rutas sintéticas/);await click('Pesaje HMI');assert.doesNotMatch(await hmi(),/PC-SIM-02/);
  await click('Compras y Balance QA');await click('Agrupaciones sintéticas anteriores');assert.match(await body(),/viaje-qa-1/);await fill('[aria-label="Cantidad a"]','4');await click('Guardar borrador QA');await fill('[aria-label="Cantidad a"]','5');await fill('[aria-label="Motivo de corrección"]','Recuento QA');await click('Guardar borrador QA');await click('Historial de versiones QA');assert.match(await body(),/Versión 2/);assert.equal(await evaljs(()=>[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Cerrar recepción — contrato pendiente')).disabled),true);
  await click('Hoja de despacho QA');assert.match(await body(),/Hoja de despacho/);await click('Tablero de despacho');assert.match(await body(),/Asignación parcial QA/);await click('Pesaje HMI');assert.match(await body(),/BAL-01/);assert.match(await body(),/ticket/i);await click('Mi reparto T2');assert.match(await body(),/Detalle de parada/);
  const external=requests.filter(r=>!r.url.startsWith(origin+'/')&&!r.url.startsWith('data:'));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.ok(headers.some(h=>Object.entries(h).some(([k,v])=>k.toLowerCase()==='content-security-policy'&&String(v).includes("connect-src 'none'"))));
  console.log('NET-08 browser PASS: rutas, página, HMI, limpieza, agrupaciones, multijaba, despacho, balanzas, tickets y reparto; cero solicitudes externas observadas');
} finally {socket?.close();server.close();if(browser.exitCode===null){const done=new Promise(ok=>browser.once('exit',ok));browser.kill();await done;}const root=resolve(tmpdir())+sep;if(!resolve(profile).startsWith(root)||!resolve(profile).slice(root.length).startsWith('aveliza-int-f03-'))throw Error('Perfil temporal fuera del ámbito');await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});}

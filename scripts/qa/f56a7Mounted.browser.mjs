import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
const width=Number(process.argv[2]||1366),height=Number(process.argv[3]||768),evidence=process.argv[4]?resolve(process.argv[4]):null;
const profile=await mkdtemp(join(tmpdir(),'aveliza-f56a7-'));
const binary=process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'/usr/bin/google-chrome';
const browser=spawn(binary,['--headless=new','--disable-background-networking','--disable-sync','--no-first-run','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const until=async fn=>{let last;for(let i=0;i<200;i++){try{const v=await fn();if(v)return v}catch(e){last=e}await delay(100)}throw last||Error('timeout')};let socket;
try{
 const port=await until(async()=>(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
 const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true})});
 let seq=0;const pending=new Map(),errors=[];const cdp=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;pending.set(id,{ok,fail});socket.send(JSON.stringify({id,method,params}))});
 socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.fail(Error(m.error.message)):p.ok(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)});
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});const delayed=width===1366?await cdp('Page.addScriptToEvaluateOnNewDocument',{source:"const f=window.fetch;window.fetch=async(...a)=>{const r=await f(...a);if(String(a[0]).includes('/__f56qa/load'))await new Promise(x=>setTimeout(x,3000));return r}"}):null;await cdp('Page.navigate',{url:'http://127.0.0.1:4186/'});
 const evaluate=async(fn,...args)=>{const r=await cdp('Runtime.evaluate',{expression:`(${fn.toString()})(...${JSON.stringify(args)})`,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const click=async text=>evaluate(text=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text);if(!b||b.disabled)throw Error('button '+text);b.click()},text);
 const fill=async(label,value)=>evaluate((label,value)=>{const e=document.querySelector('input[aria-label="'+label+'"]');if(!e)throw Error('input '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}))},label,value);
 const contains=async text=>until(()=>evaluate(text=>document.body.textContent.includes(text),text));
 if(delayed){
  await contains('Conectando al PostgreSQL QA local');
  await evaluate(()=>{const d=[...document.querySelectorAll('details')].find(x=>x.textContent.includes('Controles de evaluación simulados'));d.open=true;[...d.querySelectorAll('label')].find(x=>x.textContent.includes('Permiso simulado')).querySelector('input').click()});
  await click('Grilla de Ventas');await fill('Jabas a distribuir','5');await click('Guardar distribución en sesión');await contains('Distribuidas 5');
  await contains('La sesión cambió durante la recuperación');await contains('Distribuidas 5');
  await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:delayed.identifier});await cdp('Page.reload',{});
 }
 await contains('Programación QA recuperada');
 if(width!==1920){
 await evaluate(()=>{const d=[...document.querySelectorAll('details')].find(x=>x.textContent.includes('Controles de evaluación simulados'));d.open=true;[...d.querySelectorAll('label')].find(x=>x.textContent.includes('Permiso simulado')).querySelector('input').click()});
 await click('Compras');await fill('Motivo de ajuste','Evaluación QA');await fill('Ajuste de carga','25');await click('Aplicar ajuste en sesión');await contains('Diferencia frente a guía: -5');
 if(!await evaluate(()=>document.body.textContent.includes('Asignadas 25'))){
 await click('Grilla de Ventas');await click('Añadir segunda distribución QA');await fill('Jabas a distribuir','15');await click('Guardar distribución en sesión');
 await evaluate(()=>{const e=document.querySelector('select[aria-label="Distribución para grilla"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'distribucion-qa-b');e.dispatchEvent(new Event('change',{bubbles:true}))});
 await fill('Jabas a distribuir','10');await click('Guardar distribución en sesión');await click('Redistribuir selección ficticia');await contains('Distribución distribucion-qa-b: 10 jabas hacia linea-ruta-ficticia-b');await contains('Distribuidas 25');
 await click('Asignación de Pedidos');await fill('Camión de evaluación','QA-A');await fill('Jabas a asignar','15');await click('Asignar parte');
 await evaluate(()=>{const e=document.querySelector('select[aria-label="Distribución de evaluación"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'distribucion-qa-b');e.dispatchEvent(new Event('change',{bubbles:true}))});
 await fill('Camión de evaluación','QA-B');await fill('Jabas a asignar','10');await click('Asignar parte');await contains('Asignadas 25');
 // Preserve the journal to emulate a committed write whose acknowledgement was lost.

 } else {await click('Asignación de Pedidos');await contains('QA-A');await contains('QA-B');}
 await click('Guardar programación QA');await contains('Seleccione la ruta ficticia');
 await evaluate(()=>{const e=document.querySelector('select[aria-label="Ruta QA seleccionada"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'linea-ruta-ficticia');e.dispatchEvent(new Event('change',{bubbles:true}))});
 await evaluate(()=>{const e=document.querySelector('select[aria-label="Ruta QA segunda distribución"]');if(e){Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'linea-ruta-ficticia-b');e.dispatchEvent(new Event('change',{bubbles:true}))}});
 await evaluate(()=>{const original=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(k==='aveliza:f56a7:qa:pending')return;return original.call(this,k)}});
 await click('Guardar programación QA');await contains('Programación guardada en PostgreSQL QA: revisión');
 await cdp('Page.reload',{});await contains('Recibo QA pendiente');await click('Consultar recibo QA');await contains('Recibo QA confirmado');
 await cdp('Page.reload',{});await contains('Programación QA recuperada');await contains('Distribuidas 25');await contains('Asignadas 25');await click('Asignación de Pedidos');await contains('QA-A');await contains('QA-B');
 } else {await contains('Distribuidas 25');await contains('Asignadas 25');await click('Asignación de Pedidos');await contains('QA-A');await contains('QA-B');}
 {
  await click('Compras');await evaluate(()=>{const d=[...document.querySelectorAll('details')].find(x=>x.textContent.includes('Controles de evaluación simulados'));d.open=true;const c=[...d.querySelectorAll('label')].find(x=>x.textContent.includes('Permiso simulado')).querySelector('input');if(!c.checked)c.click()});
  await fill('Jabas presentes simuladas','15');await click('Confirmar presencia simulada');await contains('Presencia ficticia: 15 jabas');
  await evaluate(()=>{const e=document.querySelector('select[aria-label="Ruta para presencia simulada"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'linea-ruta-ficticia-b');e.dispatchEvent(new Event('change',{bubbles:true}))});
  await fill('Jabas presentes simuladas','10');await click('Confirmar presencia simulada');await contains('Presencia ficticia: 10 jabas');
  await click('Pesadas');
  const selectBlock=async index=>evaluate(index=>{const p=document.querySelector('[aria-label="Clientes de despacho · Secuencia de evaluación"]');const b=p?.querySelectorAll('button')[index];if(!b)throw Error('missing block');b.click()},index);
  const setNumber=async(label,digit)=>{await click(label);await evaluate(digit=>{const p=document.querySelector('[aria-label="Teclado táctil numérico QA"]');const b=[...p.querySelectorAll('button')].find(x=>x.textContent.trim()===digit);if(!b)throw Error('missing digit');b.click()},digit);await evaluate(()=>{const p=document.querySelector('[aria-label="Teclado táctil numérico QA"]');[...p.querySelectorAll('button')].find(x=>x.textContent.trim()==='Confirmar').click()});};
  await selectBlock(0);await setNumber('Editar Jabas','8');await setNumber('Editar Tara kg','1');await click('Capturar BAL-01 · simulado');await contains('Pesadas simuladas 8');
  await selectBlock(1);await setNumber('Editar Jabas','4');await setNumber('Editar Tara kg','1');await until(()=>evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Capturar BAL-02 · simulado');return !!b&&!b.disabled}));await click('Capturar BAL-02 · simulado');await contains('Pesadas simuladas 12');
 }
 await click('Entrar en Modo Pesaje');
 const geometry=await evaluate(()=>{const h=document.querySelector('.warehouse-weighing-hmi[data-weighing-focus="active"]').getBoundingClientRect(),p=document.querySelector('[aria-label="Persistencia QA local"]');return {top:h.top,height:h.height,width:h.width,viewport:innerHeight,viewportWidth:innerWidth,scroll:document.documentElement.scrollHeight,hidden:getComputedStyle(p).display==='none'}});
 assert.equal(geometry.hidden,true,JSON.stringify(geometry));assert.ok(geometry.top<=48&&geometry.height>=geometry.viewport*.9&&geometry.width>=geometry.viewportWidth*.95&&geometry.scroll<=geometry.viewport+1,JSON.stringify(geometry));
 if(evidence){await mkdir(evidence,{recursive:true});const s=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(evidence,'f56a7-pesadas-'+width+'.png'),Buffer.from(s.data,'base64'));}
 if(width===1920){
  await click('Salir del Modo Pesaje');
  await evaluate(()=>{const original=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(k==='aveliza:f56a9:qa:captures')return;return original.call(this,k)}});
  await click('Archivar capturas simuladas QA');await contains('Capturas simuladas archivadas: 2');
  await cdp('Page.reload',{});await contains('Capturas simuladas archivadas: 2');await click('Reintentar capturas QA');await contains('Archivo QA recuperado');
  await cdp('Page.reload',{});await contains('Capturas simuladas archivadas: 2');await contains('Programación QA recuperada');await click('Recuperar capturas en HMI');await contains('Pesadas simuladas 12');await click('Pesadas');await contains('Jabas registradas: 8');await contains('Jabas registradas: 4');await click('Entrar en Modo Pesaje');if(evidence){const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(evidence,'f56a9-recuperado-'+width+'.png'),Buffer.from(shot.data,'base64'));}
 }
 assert.deepEqual(errors,[]);console.log('F56A7_MOUNTED_QA_PASS '+width+'x'+height);
} finally{if(socket)socket.close();browser.kill();}

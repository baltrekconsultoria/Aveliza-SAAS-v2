// PES-F2 bloque B en navegador real (Edge/Chrome headless): datos sintéticos, red externa bloqueada y
// servidor simulado en memoria. Uso: node scripts/qa/avzPesF2BlockB.browser.mjs <dist> [evidencia] [ancho] [alto]
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
const root=resolve(process.argv[2]??'dist/f2-blockb-synthetic');
const evidence=process.argv[3]?resolve(process.argv[3]):null;if(evidence)await mkdir(evidence,{recursive:true});
const width=Number(process.argv[4]??1366),height=Number(process.argv[5]??768);
const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}try{const data=await readFile(file);const ext=extname(file);res.writeHead(200,{'content-type':ext==='.html'?'text/html':ext==='.js'?'text/javascript':ext==='.css'?'text/css':'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'aveliza-focus-offline-'));const binary=process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'/usr/bin/google-chrome';
const browser=spawn(binary,['--headless=new','--disable-background-networking','--disable-sync','--no-first-run','--disable-quic','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const until=async(fn,label='')=>{let last;for(let i=0;i<200;i++){try{const value=await fn();if(value)return value}catch(e){last=e}await delay(100)}throw last??Error('timeout '+label)};
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uid(1),stamp='2026-01-01T00:00:00Z';const user={id:actor,aud:'authenticated',role:'authenticated',is_anonymous:false,email:'synthetic@example.invalid',app_metadata:{},user_metadata:{},created_at:stamp};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const token=`${enc({alg:'none'})}.${enc({sub:actor,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})}.synthetic`;const session={access_token:token,refresh_token:'synthetic',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};

// Servidor simulado.
let saved=null,revision=0,crateId=100;
const crates=[['C',7.05],['M',7],['CU',5.1],['BM',3],['BMA',2.2],['BA',3],['BT',2.5],['JS',6.8],['BJ',4.5],['BP',7.1],['JM',6.7],['JC',6.9],['JA',6.2],['SE',0],['JR',null],['CI',null]]
 .map(([code,tareKg])=>({id:uid(crateId++),code,name:code==='SE'?'Sin envase':tareKg===null?'Pendiente de confirmar':'',tareKg,active:tareKg!==null,updatedAt:stamp}));
const line={id:'line-test',product_name:'Pollo Hembra',supplier_name:'Granja sintética',bird_type:'Pollo',unit:'JABAS',quantity:34,male_quantity:0,female_quantity:34,presale_quantity:null};
const order={id:'order-test',display_label:'PED-SINTETICO',customer_name:'Cliente sintético',sales_status:'Confirmado',lines:[line]};
function reply(path,body){
 if(path==='/auth/v1/token')return session;
 if(path==='/auth/v1/user')return user;
 if(path==='/rest/v1/profiles')return {id:actor,display_name:'Usuario sintético',role:'administrator',is_active:true};
 if(path==='/functions/v1/p07-verified-order-read')return body.delivery_date?{source:'sharepoint_date_candidates',complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'1',sales_status:'confirmed'}]}
  :{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{...order,id:'1',zone:'ATE',delivery_date:'2026-12-01',delivery_date_status:'available'}};
 if(path==='/functions/v1/f2-delivery-zones-read')return {delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:'ATE',status:'available'}))};
 if(path==='/rest/v1/rpc/p07_sales_orders_read')return {baseline_ready:true,total:1,last_header_sync_at:null,last_detail_sync_at:null,orders:[order]};
 if(path==='/rest/v1/rpc/t1_ro_routes_by_date_v1')return {items:[{id:uid(10),code:'R-SINT-1',date:body.p_route_date,purchaseCode:'COMPRA-SINT-1',vehicleId:null,vehicleCode:null,plate:'SIN-123',status:'scheduled',version:1}],limit:20,offset:0,hasMore:false,navigationLimitReached:false};
 if(path==='/rest/v1/rpc/t1_ro_route_detail_v1')return {id:uid(10),code:'R-SINT-1',status:'scheduled',version:1,purchaseCode:'COMPRA-SINT-1',purchaseStatus:null,supplier:'Granja sintética',vehicleId:null,vehicleCode:null,plate:'SIN-123',trailer:null,commercialVersion:1,syncedCommercialVersion:1,sourceCommercialVersion:1,lines:[{id:uid(100),productCode:'PH',product:'Pollo Hembra',assigned:40,actual:null,density:8}],linesHasMore:false};
 if(path==='/rest/v1/rpc/t1_ro_route_supply_v1')return {routeId:uid(10),purchaseOrderId:uid(200),routeDate:'2026-12-01',routeStatus:'scheduled',routeVersion:1,destinationId:'9f014d6e-6291-42af-881d-5c583944a275',lines:[{routeLineId:uid(100),purchaseOrderItemId:uid(201),assignedCrates:40,actualCrates:null}],linesHasMore:false};
 const name=path.startsWith('/rest/v1/rpc/f2_eval_')?path.split('/').pop():'';
 if(name==='f2_eval_session_save'){saved=body.p_payload;return {mode:'evaluation',revision:++revision,replayed:false};}
 if(name==='f2_eval_session_load')return {mode:'evaluation',day:body.p_day,revision,payload:saved};
 if(name==='f2_eval_truck_status')return {canConfirm:true,trucks:[]};
 if(name==='f2_eval_vehicles')return [];
 if(name==='f2_eval_can_supervise')return true;
 if(name==='f2_eval_crate_types')return {canEdit:true,types:crates};
 if(name==='f2_eval_crate_type_save'){const found=crates.find(c=>c.id===body.p_id);
  if(found)Object.assign(found,{name:body.p_name,tareKg:body.p_tare,active:body.p_active,updatedAt:new Date().toISOString()});
  else crates.push({id:uid(crateId++),code:body.p_code,name:body.p_name,tareKg:body.p_tare,active:body.p_active,updatedAt:new Date().toISOString()});
  return null;}
 return undefined;
}

let socket;const errors=[];
try{
 const port=await until(async()=>(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0],'devtools');const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true})});
 let seq=0;const waiting=new Map();
 const cdp=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;waiting.set(id,{ok,fail});socket.send(JSON.stringify({id,method,params}))}).catch(error=>{if(method.startsWith('Fetch.'))return;throw error;});
 const respond=(requestId,data,status=200)=>cdp('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Headers',value:'*'},{name:'Access-Control-Allow-Methods',value:'GET, POST, OPTIONS'}],body:Buffer.from(JSON.stringify(data)).toString('base64')});
 socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id&&waiting.has(m.id)){const p=waiting.get(m.id);waiting.delete(m.id);m.error?p.fail(Error(m.error.message)):p.ok(m.result);return;}
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
  if(m.method!=='Fetch.requestPaused')return;const {requestId,request}=m.params;
  if(request.url.startsWith(origin+'/')){void cdp('Fetch.continueRequest',{requestId});return;}
  const u=new URL(request.url);if(u.hostname!=='tvwjtuotawpamkgtiote.supabase.co'){void cdp('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}
  if(request.method==='OPTIONS'){void respond(requestId,{});return;}
  const value=reply(u.pathname,JSON.parse(u.pathname.startsWith('/auth/')?'{}':request.postData||'{}'));
  void respond(requestId,value===undefined?{message:'denied'}:value,value===undefined?403:200);});
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 const evaluate=async(fn,...args)=>{const r=await cdp('Runtime.evaluate',{expression:`(${fn.toString()})(...${JSON.stringify(args)})`,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
 const screenshot=async name=>{if(evidence){await delay(200);const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(evidence,`${name}-${width}x${height}.png`),Buffer.from(shot.data,'base64'));}};
 const has=value=>until(()=>evaluate(value=>document.body.textContent.includes(value),value),value);
 const press=async selector=>{await until(()=>evaluate(selector=>{const e=document.querySelector(selector);if(!e||e.disabled)return false;e.scrollIntoView({block:'nearest'});e.click();return true},selector),selector);await delay(60);};
 const click=async text=>{await until(()=>evaluate(text=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text&&!x.disabled&&x.getClientRects().length);if(!e)return false;e.scrollIntoView({block:'nearest'});e.click();return true},text),text);await delay(60);};
 const inside=async(scope,text)=>{await until(()=>evaluate((scope,text)=>{const e=[...document.querySelectorAll(scope+' button')].find(x=>x.textContent.trim().includes(text)&&!x.disabled);if(!e)return false;e.scrollIntoView({block:'nearest'});e.click();return true},scope,text),scope+' '+text);await delay(60);};
 const fill=async(selector,value)=>{await until(()=>evaluate((selector,value)=>{const e=document.querySelector(selector);if(!e)return false;e.scrollIntoView({block:'nearest'});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,value);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));return true},selector,value),selector);await delay(60);};
 const aria=label=>`[aria-label="${label}"]`;
 const key=async(pad,digit)=>{await evaluate((pad,digit)=>{const e=[...document.querySelector(pad).querySelectorAll('button')].find(b=>b.textContent.trim()===digit);if(!e)throw Error('missing key '+digit);e.click()},pad,digit);await delay(40);};
 const byAria=async(prefix,suffix='')=>{await until(()=>evaluate((prefix,suffix)=>{const e=[...document.querySelectorAll('button')].find(b=>{const l=b.getAttribute('aria-label')??'';return l.startsWith(prefix)&&l.endsWith(suffix)&&!b.disabled});if(!e)return false;e.click();return true},prefix,suffix),prefix);await delay(60);};

 await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await cdp('Page.navigate',{url:origin+'/'});
 await until(()=>evaluate(()=>!!document.querySelector('input[type=email]')),'login');await fill('input[type=email]','synthetic@example.invalid');await fill('input[type=password]','synthetic');await click('Ingresar');

 // PES-F2-UX-01: cada panel abre como ventana modal, visible sin desplazarse y devolviendo el foco.
 const mouse=async(x,y)=>{for(const type of ['mousePressed','mouseReleased'])await cdp('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});await delay(120);};
 const escape=async()=>{for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(120);};
 const isOpen=()=>evaluate(()=>!!document.querySelector('[data-f2-board-modal]'));
 const open=async trigger=>{const at=await until(()=>evaluate(trigger=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===trigger&&!x.disabled&&x.getClientRects().length);if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}},trigger),trigger);await mouse(at.x,at.y);await until(isOpen,'modal '+trigger);};
 const focusBack=trigger=>until(()=>evaluate(trigger=>document.activeElement?.textContent.trim()===trigger,trigger),'foco '+trigger);
 const modal=async(trigger,title,content,shot)=>{
  await open(trigger);
  const state=await evaluate(content=>{const d=document.querySelector('[data-f2-board-modal]'),r=d.getBoundingClientRect(),hidden=[],small=[];
   const onScreen=e=>{const b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return !!top&&(e===top||e.contains(top));};
   const first={modal:d.matches(':modal'),title:document.getElementById(d.getAttribute('aria-labelledby')).textContent,content:!!d.querySelector('[aria-label="'+content+'"]'),focus:d.contains(document.activeElement),inside:r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,top:Math.round(r.top),height:Math.round(r.height),close:onScreen(d.querySelector('button'))};
   for(const b of d.querySelectorAll('button')){b.scrollIntoView({block:'nearest'});const box=b.getBoundingClientRect(),name=b.getAttribute('aria-label')??b.textContent.trim().slice(0,40);if(!onScreen(b))hidden.push(name);if(box.height<40||box.width<40)small.push(name);}
   d.scrollTop=0;return {...first,hidden,small,horizontal:d.scrollWidth-d.clientWidth};},content);
  console.log('MODAL '+trigger+' '+JSON.stringify(state));
  assert.deepEqual({modal:state.modal,title:state.title,content:state.content,focus:state.focus,inside:state.inside,close:state.close,hidden:state.hidden,small:state.small},{modal:true,title,content:true,focus:true,inside:true,close:true,hidden:[],small:[]},'modal '+trigger);
  assert.ok(state.horizontal<=1,'sin desplazamiento horizontal en la ventana');
  await screenshot(shot);
  // Con una lista larga se desplaza el contenido de la ventana y «Cerrar» sigue a la vista.
  const long=await evaluate(()=>{const d=document.querySelector('[data-f2-board-modal]'),filler=document.createElement('div');filler.style.height='3000px';d.lastElementChild.append(filler);d.scrollTop=d.scrollHeight;
   const r=d.getBoundingClientRect(),close=d.querySelector('button'),b=close.getBoundingClientRect(),result={scrolled:d.scrollTop>0,inside:r.top>=0&&r.bottom<=innerHeight,close:document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===close};filler.remove();d.scrollTop=0;return result;});
  assert.deepEqual(long,{scrolled:true,inside:true,close:true},'lista larga en '+trigger);
  await escape();await until(async()=>!await isOpen(),'Esc '+trigger);await focusBack(trigger);
  await open(trigger);await inside('[data-f2-board-modal]','Cerrar');await until(async()=>!await isOpen(),'Cerrar '+trigger);await focusBack(trigger);
 };

 // B5: maestro de jabas: alta, duplicado, edición y desactivación.
 await click('Maestros T2');await until(()=>evaluate(()=>!!document.querySelector('[data-f2-crate="M"]')),'maestro');
 await fill(aria('Código de la jaba nueva'),'ZZ');await fill(aria('Descripción de la jaba nueva'),'Jaba sintética');await fill(aria('Tara de la jaba nueva'),'4.2');await click('Agregar jaba');await has('ZZ guardada.');
 await fill(aria('Código de la jaba nueva'),'ZZ');await fill(aria('Tara de la jaba nueva'),'4');await click('Agregar jaba');await has('Ya existe una jaba con ese código.');
 await fill(aria('Tara de ZZ'),'4.25');await press(aria('Guardar ZZ'));await until(()=>crates.find(c=>c.code==='ZZ').tareKg===4.25,'tara editada');
 await until(()=>evaluate(()=>document.querySelector('[aria-label="Tara de ZZ"]')?.value==='4.25'),'refresco');
 await press(aria('Desactivar ZZ'));await until(()=>evaluate(()=>document.querySelector('[data-f2-crate="ZZ"]')?.textContent.includes('Inactiva')),'inactiva');
 await press(aria('Activar JR'));await has('Sin tara confirmada no se puede activar.');
 await evaluate(()=>document.querySelector('[data-f2-crate="ZZ"]').scrollIntoView({block:'center'}));
 await screenshot('01-maestro-de-jabas');

 // Dos camiones para el mismo cliente.
 await click('Asignación de pedidos');await fill('input[aria-label="Jornada operacional"]','2026-12-01');await has('PED-SINTETICO');await click('Camiones');
 const card=name=>`[data-assignment-truck="${name}"]`;
 const cardHas=(name,value)=>until(()=>evaluate((selector,value)=>document.querySelector(selector)?.textContent.includes(value),card(name),value),name+' '+value);
 for(const truck of ['CAMION-A','CAMION-B']){await fill(aria('Nueva referencia de tráiler'),truck);await click('Agregar tráiler');await cardHas(truck,truck);}
 for(const truck of ['CAMION-A','CAMION-B']){await byAria('Seleccionar camión '+truck);await byAria('Asignar parcial');await byAria('Cantidad H');await key(aria('Teclado numérico de asignación'),'1');await key(aria('Teclado numérico de asignación'),'7');await click('Listo');await click('Aplicar cantidades');await cardHas(truck,'17 jabas');
  await byAria('Seleccionar camión '+truck);await click('Confirmar camión');await click('Sí, confirmar');await cardHas(truck,'CONFIRMADO');}

 await click('Pesadas');
 const board=aria('Estación de pesaje');
 await until(()=>evaluate(board=>!!document.querySelector(board),board),'tablero');
 await inside('[data-f2-truck-orders]','Cliente sintético');
 // B3: tocar la línea de abastecimiento precarga la densidad.
 await until(()=>evaluate(()=>!!document.querySelector('[data-f2-origin-row]')),'origen');
 await press('[data-f2-origin-row]');
 await until(()=>evaluate(()=>document.querySelector('[data-f2-origin-facts]')?.dataset.f2OriginFacts==='auto'),'precarga');
 assert.equal(await evaluate(()=>document.querySelector('[aria-label="Ave y densidad"] [aria-pressed="true"]')?.textContent),'H 8');
 await screenshot('02-origen-precargado');
 await press(aria('Jaba M'));

 // Error visible: peso manual sin motivo.
 await click('Peso manual (evaluación)');await fill(aria('Peso bruto manual'),'50');await click('Usar peso manual');
 await has('motivo');await screenshot('03-error-sin-motivo');
 const weigh=async gross=>{if(!await evaluate(()=>!!document.querySelector('[data-f2-manual]')))await click('Peso manual (evaluación)');await fill(aria('Peso bruto manual'),gross);await fill(aria('Motivo de la captura manual'),'prueba fuera de la estación');await click('Usar peso manual');await until(()=>evaluate(()=>document.querySelector('[data-f2-pending-source]')?.dataset.f2PendingSource==='manual'),'pendiente');};
 // B2 y B4: 17 jabas en 5 + 5 + 5 + 2.
 let n=0;
 for(const [quantity,gross,tower] of [['5','75','1'],['5','76','2'],['5','77','3'],['2','31','4']]){
  await weigh(gross);await key('[data-f2-keypad]',quantity);await fill(aria('Número de torre'),tower);
  if(!n)await screenshot('04-captura-manual-pendiente');
  await click('AGREGAR A LISTA 1');await has('Pesada agregada a la lista 1.');n++;
  await until(()=>evaluate(n=>document.querySelector('[aria-label="Lista 1"]').textContent.includes(n+' Pesajes'),n),'pesajes');
 }
 await has('17 / 17 Jabas');await screenshot('05-cuatro-torres-17-jabas');

 // Lista 2: el otro camión del mismo cliente no arrastra datos.
 await press(aria('Seleccionar lista 2'));await until(()=>evaluate(()=>document.querySelector('[aria-label="Lista 2"]').textContent.includes('CAMION-B')),'lista 2');
 assert.ok(await evaluate(()=>document.querySelector('[aria-label="Lista 2"]').textContent.includes('0 Pesajes')));
 await press('[data-f2-origin-row]');await until(()=>evaluate(()=>document.querySelector('[data-f2-origin-facts]')?.dataset.f2OriginFacts==='auto'),'precarga 2');
 await press(aria('Jaba M'));
 // B3: corrección de densidad con motivo (selección libre sobre lo que informa el origen).
 await click('Selección libre');await inside(aria('Ave y densidad'),'H 9');
 await click('Activar lecturas simuladas de balanza').catch(()=>evaluate(()=>{const box=[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Balanzas simuladas'))?.querySelector('input');if(box&&!box.checked)box.click();}));
 await press('[aria-label^="Captura balanza"]:not(:disabled)');await key('[data-f2-keypad]','3');await click('AGREGAR A LISTA 2');
 await has('Indique el motivo del cambio de densidad');await screenshot('06-motivo-de-densidad-obligatorio');
 await fill(aria('Motivo del cambio de densidad'),'más aves por jaba');await click('AGREGAR A LISTA 2');await has('Pesada agregada a la lista 2.');
 // B4: sin jaba, por unidades.
 await weigh('12');await click('Sin jaba · por unidades');await key('[data-f2-keypad]','6');await click('AGREGAR A LISTA 2');
 await until(()=>evaluate(()=>document.querySelector('[aria-label="Lista 2"]').textContent.includes('2 Pesajes')),'unidades');
 await screenshot('07-simulada-manual-y-unidades');

 // B5/B3: opciones de la jornada.
 await open('Opciones del día: jabas y densidades');
 // Con el teclado en pantalla abierto, Esc cierra solo el teclado.
 await press(aria('Código de la variante'));await evaluate(()=>document.querySelector('[aria-label="Código de la variante"]').focus());
 await until(()=>evaluate(()=>!!document.querySelector('[data-f2-touch-keyboard]')),'teclado');await screenshot('08b-teclado-sobre-la-ventana');
 await escape();assert.equal(await isOpen(),true,'la ventana sigue abierta');assert.equal(await evaluate(()=>!!document.querySelector('[data-f2-touch-keyboard]')),false);
 await press(aria('Jaba JC habilitada hoy'));await fill(aria('Código de la variante'),'PV2');await fill(aria('Aves por jaba de la variante'),'2');await click('Agregar variante');
 await until(()=>evaluate(()=>[...document.querySelectorAll('[aria-label="Ave y densidad"] button')].some(b=>b.textContent==='PV2')),'variante');
 assert.equal(await evaluate(()=>document.querySelector('[aria-label="Jaba JC"]').disabled),true);
 await screenshot('08-opciones-de-la-jornada');
 await inside('[data-f2-board-modal]','Cerrar');await until(async()=>!await isOpen(),'cerrar opciones');
 await modal('Opciones del día: jabas y densidades','Jabas y densidades habilitadas hoy','Jabas y densidades de la jornada','11-modal-opciones');
 await modal('CLIENTES','Cliente para la lista 2','Clientes de la jornada','12-modal-clientes');
 await modal('Rangos kg/ave','Rangos kg/ave por producto','Rangos kg por ave','13-modal-rangos');

 // B1 y B6: grabar registros separados por camión y anular una pesada grabada con supervisión.
 await click('GRABAR REGISTRO');await has('grabado');await press(aria('Seleccionar lista 1'));await click('GRABAR REGISTRO');await has('grabado');
 await press('[aria-label="Lista 1"] tbody tr');await click('ANULAR (SUPERVISOR)');
 await fill(aria('Motivo para quitar la pesada'),'jaba mal contada');await screenshot('09-anulacion-supervisada');await click('Confirmar');await has('12 / 17 Jabas');
 await modal('Consulta Registros','Registros grabados','Registros grabados','14-modal-registros');
 await open('Consulta Registros');
 const records=await evaluate(()=>document.querySelector('[aria-label="Registros grabados"]').textContent);
 assert.match(records,/CAMION-B/);assert.match(records,/CAMION-A/);
 await screenshot('10-registros-por-camion');
 await escape();await until(async()=>!await isOpen(),'cerrar registros');

 // Presentación: sin desplazamiento horizontal, ningún botón tapado y tamaño mínimo de operación.
 await evaluate(()=>{for(const e of document.querySelectorAll('*'))if(e.scrollTop)e.scrollTop=0;});
 const layout=await evaluate(board=>{const covered=[],small=[];let total=0;
  for(const b of document.querySelectorAll(board+' button')){if(!b.getClientRects().length)continue;b.scrollIntoView({block:'nearest',inline:'nearest'});const r=b.getBoundingClientRect(),name=b.getAttribute('aria-label')??b.textContent.trim().slice(0,40);total++;
   const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!top||!(b===top||b.contains(top)))covered.push(name);
   if(r.height<40||r.width<40)small.push(name+' '+Math.round(r.width)+'x'+Math.round(r.height));}
  for(const e of document.querySelectorAll('*'))if(e.scrollTop)e.scrollTop=0;
  const box=s=>document.querySelector(s)?.getBoundingClientRect();
  const scale=box('[aria-label="Peso balanza 1"]'),add=[...document.querySelectorAll(board+' button')].find(b=>b.textContent==='AGREGAR A LISTA 1').getBoundingClientRect();
  return {total,covered,small,horizontal:document.documentElement.scrollWidth-innerWidth,scaleTop:Math.round(scale.top),addBottom:Math.round(add.bottom),viewport:innerHeight};},board);
 console.log('LAYOUT '+JSON.stringify(layout));
 assert.ok(layout.horizontal<=1,'sin desplazamiento horizontal');assert.deepEqual(layout.covered,[],'sin botones tapados');

 await click('Guardar evaluación');await until(()=>saved?.captures?.length>=6,'guardado');
 assert.deepEqual([...new Set(saved.captures.map(c=>c.source))].sort(),['manual','simulator']);
 assert.equal(saved.captures.filter(c=>c.trailer==='CAMION-A').reduce((t,c)=>t+c.crates,0),17);
 assert.equal(saved.annulments.length,1);assert.equal(saved.lists.length,2);
 assert.deepEqual(errors,[]);console.log(`AVZ_PESF2_BLOCK_B_BROWSER_PASS: ${width}x${height}, synthetic offline`);
}catch(error){
 if(evidence&&socket){try{const id=999999;const done=new Promise(ok=>socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id===id)ok(m.result);}));socket.send(JSON.stringify({id,method:'Page.captureScreenshot',params:{format:'png'}}));const shot=await done;await writeFile(join(evidence,'_fallo.png'),Buffer.from(shot.data,'base64'));}catch{}}
 console.log('page errors',errors.slice(0,3));throw error;
}finally{socket?.close();server.close();if(browser.exitCode===null){const done=new Promise(ok=>browser.once('exit',ok));browser.kill();await done;}const base=resolve(tmpdir())+sep,target=resolve(profile);if(!target.startsWith(base)||!target.slice(base.length).startsWith('aveliza-focus-offline-'))throw Error('temporary path mismatch');await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300});}

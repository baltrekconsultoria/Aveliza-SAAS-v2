// Synthetic browser test: external network blocked, no hosted credentials or data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
const root=resolve(process.argv[2]??'dist/f2-focus-synthetic');
const evidence=process.argv[3]?resolve(process.argv[3]):null;if(evidence)await mkdir(evidence,{recursive:true});
const width=Number(process.argv[4]??1366),height=Number(process.argv[5]??768);
const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}try{const data=await readFile(file);const ext=extname(file);res.writeHead(200,{'content-type':ext==='.html'?'text/html':ext==='.js'?'text/javascript':ext==='.css'?'text/css':'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'aveliza-focus-offline-'));const binary=process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'/usr/bin/google-chrome';
const browser=spawn(binary,['--headless=new','--disable-background-networking','--disable-sync','--no-first-run','--disable-quic','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const until=async fn=>{let last;for(let i=0;i<200;i++){try{const value=await fn();if(value)return value}catch(e){last=e}await delay(100)}throw last??Error('timeout')};
const actor='00000000-0000-4000-8000-000000000001',stamp='2026-01-01T00:00:00Z';const user={id:actor,aud:'authenticated',role:'authenticated',is_anonymous:false,email:'synthetic@example.invalid',app_metadata:{},user_metadata:{},created_at:stamp};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const token=`${enc({alg:'none'})}.${enc({sub:actor,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})}.synthetic`;const session={access_token:token,refresh_token:'synthetic',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};
let socket;const errors=[];
try{
 const port=await until(async()=>(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true})});let seq=0;const pending=new Map();const cdp=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;pending.set(id,{ok,fail});socket.send(JSON.stringify({id,method,params}))}).catch(error=>{if(method.startsWith('Fetch.')&&error.message==='Invalid InterceptionId.')return;throw error});
 const screenshot=async name=>{if(evidence){const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(evidence,name+'.png'),Buffer.from(shot.data,'base64'));}};
 const respond=(requestId,data,status=200)=>cdp('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Headers',value:'*'},{name:'Access-Control-Allow-Methods',value:'GET, POST, OPTIONS'}],body:Buffer.from(JSON.stringify(data)).toString('base64')});
 let saved=null,revision=0;
 socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.fail(Error(m.error.message)):p.ok(m.result);return;}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);if(m.method!=='Fetch.requestPaused')return;const {requestId,request}=m.params;if(request.url.startsWith(origin+'/')){void cdp('Fetch.continueRequest',{requestId});return;}const u=new URL(request.url);if(u.hostname!=='tvwjtuotawpamkgtiote.supabase.co'){void cdp('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}if(request.method==='OPTIONS'){void respond(requestId,{});return;}if(u.pathname==='/auth/v1/token'){void respond(requestId,session);return;}if(u.pathname==='/auth/v1/user'){void respond(requestId,user);return;}if(u.pathname==='/rest/v1/profiles'){void respond(requestId,{id:actor,display_name:'Usuario sintético',role:'net09_viewer',is_active:true});return;}if(u.pathname==='/functions/v1/p07-verified-order-read'){const body=JSON.parse(request.postData||'{}');const payload=body.delivery_date?{source:'sharepoint_date_candidates',complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'1',sales_status:'confirmed'}]}:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:'1',zone:'ATE',display_label:'PED-TEST',customer_name:'Cliente test',sales_status:'Confirmado',delivery_date:'2026-12-01',delivery_date_status:'available',lines:[{id:'line-test',product_name:'Producto test',supplier_name:null,bird_type:null,unit:'JABAS',quantity:10,male_quantity:0,female_quantity:0,presale_quantity:null}]}};void respond(requestId,payload);return;}if(u.pathname==='/functions/v1/f2-delivery-zones-read'){const body=JSON.parse(request.postData||'{}');void respond(requestId,{delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:'ATE',status:'available'}))});return;}if(u.pathname.startsWith('/rest/v1/rpc/f2_eval_')){const name=u.pathname.split('/').pop(),args=JSON.parse(request.postData||'{}'),day=args.p_day??'2026-12-01';if(name==='f2_eval_session_save'){saved=args.p_payload;revision++;void respond(requestId,{mode:'evaluation',revision,replayed:false});return;}if(name==='f2_eval_session_load'){void respond(requestId,{mode:'evaluation',day,revision,payload:saved});return;}if(name==='f2_eval_truck_status'){void respond(requestId,{canConfirm:true,trucks:[]});return;}if(name==='f2_eval_vehicles'){void respond(requestId,[]);return;}}if(u.pathname==='/rest/v1/rpc/t1_ro_routes_by_date_v1'){void respond(requestId,{items:[],limit:20,offset:0,hasMore:false,navigationLimitReached:false});return;}if(u.pathname==='/rest/v1/rpc/p07_sales_orders_read'){void respond(requestId,{baseline_ready:true,total:1,last_header_sync_at:null,last_detail_sync_at:null,orders:[{id:'order-test',display_label:'PED-TEST',customer_name:'Cliente test',sales_status:'Confirmado',lines:[{id:'line-test',product_name:'Producto test',supplier_name:null,bird_type:null,unit:'JABAS',quantity:10,male_quantity:0,female_quantity:0,presale_quantity:null}]}]});return;}void respond(requestId,{message:'denied'},403);});
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 const evaluate=async(fn,...args)=>{const r=await cdp('Runtime.evaluate',{expression:`(${fn.toString()})(...${JSON.stringify(args)})`,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
 const click=async text=>evaluate(text=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text);if(!e)throw Error('missing '+text);e.click()},text);
 const fill=async(sel,value)=>evaluate((sel,value)=>{const e=document.querySelector(sel);if(!e)throw Error('missing '+sel);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));},sel,value);
 await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await cdp('Page.navigate',{url:origin+'/'});await until(()=>evaluate(()=>!!document.querySelector('input[type=email]')));await fill('input[type=email]','synthetic@example.invalid');await fill('input[type=password]','synthetic');await click('Ingresar');await until(()=>evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Pesadas')));await screenshot('candidato-gestion-sintetica');
 // Cada bloque conserva una comprobación de la versión anterior, sobre la pantalla actual.
 const text=()=>evaluate(()=>document.body.textContent);
 const has=value=>until(()=>evaluate(value=>document.body.textContent.includes(value),value));
 const press=async selector=>{await until(()=>evaluate(selector=>{const e=document.querySelector(selector);return !!e&&!e.disabled},selector));await evaluate(selector=>document.querySelector(selector).click(),selector);};
 const byAria=async(prefix,suffix='')=>{const find=(prefix,suffix,go)=>{const e=[...document.querySelectorAll('button')].find(b=>{const l=b.getAttribute('aria-label')??'';return l.startsWith(prefix)&&l.endsWith(suffix)&&!b.disabled});if(go)e.click();return !!e};await until(()=>evaluate(find,prefix,suffix,false));await evaluate(find,prefix,suffix,true);};
 const key=async(pad,digit)=>evaluate((pad,digit)=>{const e=[...document.querySelector(pad).querySelectorAll('button')].find(b=>b.textContent.trim()===digit);if(!e)throw Error('missing key '+digit);e.click()},pad,digit);
 const drag=async(fromSelector,toSelector)=>{const c=await evaluate((a,b)=>{const source=document.querySelector(a),target=document.querySelector(b);target.scrollIntoView({block:'nearest'});source.scrollIntoView({block:'nearest'});const x=source.getBoundingClientRect(),y=target.getBoundingClientRect();return {sx:x.left+x.width/2,sy:x.top+x.height/2,tx:y.left+y.width/2,ty:y.top+Math.min(y.height/2,40)}},fromSelector,toSelector);await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:c.sx,y:c.sy});await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:c.sx,y:c.sy,button:'left',clickCount:1});for(let i=1;i<=8;i++)await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:c.sx+(c.tx-c.sx)*i/8,y:c.sy+(c.ty-c.sy)*i/8,button:'left',buttons:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:c.tx,y:c.ty,button:'left',clickCount:1});};
 const card=name=>'[data-assignment-truck="'+name+'"]';
 const cardHas=(name,value)=>until(()=>evaluate((selector,value)=>document.querySelector(selector)?.textContent.includes(value),card(name),value));
 // Compras: la herramienta general de rutas sigue fuera de la evaluación.
 await click('Compras y rutas T1');
 await has('La herramienta general de rutas está fuera del alcance de esta evaluación.');
 await screenshot('candidato-compras-sinteticas');
 await click('Grilla de ventas');
 assert.equal(await evaluate(()=>!!document.querySelector('[aria-label="Grilla de ventas"]')),true);
 assert.equal(await evaluate(()=>getComputedStyle(document.querySelector('.f2-sales-demand-grid h2')).color),'rgb(23, 35, 51)');
 await screenshot('candidato-demanda-sintetica');
 // Asignación: dos camiones, cantidades parciales y traslado de ida y vuelta.
 await click('Asignación de pedidos');
 await fill('input[aria-label="Jornada operacional"]','2026-12-01');
 await has('PED-TEST');
 await click('Camiones');
 for(const truck of ['TRAILER-A','TRAILER-B']){await fill('input[aria-label="Nueva referencia de tráiler"]',truck);await click('Agregar tráiler');await cardHas(truck,truck);}
 const assign=async(truck,digit)=>{await byAria('Seleccionar camión '+truck);await byAria('Asignar parcial');await byAria('Cantidad Cant. de');await key('[aria-label="Teclado numérico de asignación"]',digit);await click('Listo');await click('Aplicar cantidades');await cardHas(truck,digit+' jabas');};
 await assign('TRAILER-A','2');
 const delivery='button[aria-label="Cambiar orden de entrega de Cliente test"]';
 await drag(delivery,card('TRAILER-B'));await cardHas('TRAILER-B','2 jabas');await cardHas('TRAILER-A','0 jabas');
 await drag(delivery,card('TRAILER-A'));await cardHas('TRAILER-A','2 jabas');await cardHas('TRAILER-B','0 jabas');
 await assign('TRAILER-B','1');
 await screenshot('candidato-camiones-sintetica');
 assert.equal(await evaluate(()=>[...document.querySelectorAll('[data-assignment-truck]')].filter(e=>e.getBoundingClientRect().height>0).length),6);
 assert.ok(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'sin desplazamiento horizontal');
 // Hoja de despacho: M/H, contraste y reorden de filas.
 await click('Grilla');
 await screenshot('candidato-grilla-sintetica');
 for(const sex of ['M','H']){await press('[aria-label^="Editar '+sex+' en jabas"]');await key('[aria-label="Teclado numérico táctil de despacho"]','1');await click('Confirmar');}
 await has('Coincide con jabas');
 const contrasts=await evaluate(()=>{const matrix=document.querySelector('#warehouse-t2-sheet-view');if(!matrix)throw Error('missing light sheet scope');function rgb(s){const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;const context=canvas.getContext('2d');context.fillStyle=s;context.fillRect(0,0,1,1);return [...context.getImageData(0,0,1,1).data].slice(0,3)}function luminance(c){const v=c.map(n=>{const x=n/255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]}function ratio(e){let bg=e;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;const a=luminance(rgb(getComputedStyle(e).color)),b=luminance(rgb(getComputedStyle(bg).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}return [matrix.querySelector('h2'),matrix.querySelector('th'),matrix.querySelector('tbody td:nth-child(2)'),matrix.querySelector('[aria-label^="Editar M en jabas"]'),matrix.querySelector('button svg')].map(ratio)});assert.ok(contrasts.every((value,index)=>value>=(index===4?3:4.5)),JSON.stringify(contrasts));
 const reorder=async()=>{const c=await evaluate(()=>{const rows=[...document.querySelectorAll('tr[data-dispatch-drag-kind="row"]')],a=rows[1].children[3],b=rows[0].children[3];a.scrollIntoView({block:'center'});const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return {sx:x.left+x.width/2,sy:x.top+x.height/2,tx:y.left+y.width/2,ty:y.top+y.height/2}});await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:c.sx,y:c.sy});await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:c.sx,y:c.sy,button:'left',clickCount:1});for(let i=1;i<=8;i++)await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:c.sx+(c.tx-c.sx)*i/8,y:c.sy+(c.ty-c.sy)*i/8,button:'left',buttons:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:c.tx,y:c.ty,button:'left',clickCount:1});};
 await reorder();assert.equal(await evaluate(()=>document.querySelector('tr[data-dispatch-drag-kind="row"]').textContent.includes('TRAILER-B')),true);await reorder();assert.equal(await evaluate(()=>document.querySelector('tr[data-dispatch-drag-kind="row"]').textContent.includes('TRAILER-A')),true);
 // Pesadas: camión confirmado, lectura simulada, límite de la asignación y captura en el tablero.
 await click('Camiones');
 await byAria('Seleccionar camión TRAILER-A');
 await click('Confirmar camión');await click('Sí, confirmar');await cardHas('TRAILER-A','CONFIRMADO');
 await click('Pesadas');
 const board='[aria-label="Estación de pesaje"]';
 await until(()=>evaluate(board=>!!document.querySelector(board),board));
 await click('Activar lecturas simuladas de balanza');
 await until(()=>evaluate(()=>[...document.querySelectorAll('[data-f2-truck-orders] button')].some(b=>b.textContent.includes('Cliente test'))));
 await evaluate(()=>[...document.querySelectorAll('[data-f2-truck-orders] button')].find(b=>b.textContent.includes('Cliente test')).click());
 await press('[aria-label="Jaba JA"]');
 const capture=async()=>press('[aria-label^="Captura balanza"]:not(:disabled)');
 const add=()=>click('AGREGAR A LISTA 1');
 await capture();await key('[data-f2-keypad]','3');await add();
 await has('Exceso de 1 jaba(s) sobre la planificación original (2)');
 await delay(300);assert.equal(await evaluate(()=>document.querySelector('[aria-label="Lista 1"] [data-f2-row-source]')),null,'el exceso sin fuente no se registra');
 await click('Cancelar exceso');
 await key('[data-f2-keypad]','2');await add();
 await has('Pesada agregada a la lista 1.');
 const list=await evaluate(()=>{const l=document.querySelector('[aria-label="Lista 1"]'),[gross,net,crates]=[...document.querySelectorAll('[aria-label="Totales lista 1"] td')].map(e=>Number(e.textContent));return {gross,net,crates,source:l.querySelector('[data-f2-kg-source]')?.textContent,row:l.querySelector('[data-f2-row-source]')?.textContent}});
 assert.deepEqual([list.crates,list.source,list.row],[2,'kg simulados','S']);
 assert.ok(Math.abs(list.gross-2*6.2-list.net)<0.11,JSON.stringify(list));
 await screenshot('candidato-pesadas-normal-sintetica');
 for(const n of ['2','1']){await press('[aria-label="Seleccionar lista '+n+'"]');await until(()=>evaluate(n=>document.querySelector('[aria-label="Seleccionar lista '+n+'"]').getAttribute('aria-pressed')==='true',n));}
 // Modo trabajo: tapa el menú, sin desplazamiento general; los controles de captura caben en pantalla.
 const state=await evaluate(board=>{const work=document.querySelector('.f2-live-sales-workspace[data-f2-work-mode]'),box=work.getBoundingClientRect(),nav=document.querySelector('nav[aria-label="Vistas de Fase 2"]').getBoundingClientRect(),top=document.elementFromPoint(nav.left+5,nav.top+5);const controls=[...document.querySelectorAll('[data-f2-keypad], '+board+' fieldset, '+board+' [aria-label^="Lista "] > button:nth-of-type(2)')];return {width:innerWidth,height:innerHeight,position:getComputedStyle(work).position,covers:box.left<=0&&box.top<=0&&box.right>=innerWidth-20&&box.bottom>=innerHeight,menuCovered:work.contains(top),docHeight:document.documentElement.scrollHeight,controlsBottom:Math.max(...controls.map(e=>e.getBoundingClientRect().bottom))}},board);
 await screenshot('candidato-pesadas-pantalla-completa-sintetica');
 assert.equal(state.position,'fixed');assert.ok(state.covers&&state.menuCovered,JSON.stringify(state));
 assert.ok(state.docHeight<=state.height+1,JSON.stringify(state));
 if(state.width>=1280&&state.height>=730)assert.ok(state.controlsBottom<=state.height+1,JSON.stringify(state));
 await click('Salir de Pesadas');
 await until(()=>evaluate(()=>!document.querySelector('[data-f2-work-mode]')));
 assert.equal(await evaluate(()=>{const nav=document.querySelector('nav[aria-label="Vistas de Fase 2"]');nav.scrollIntoView();const r=nav.getBoundingClientRect();return nav.contains(document.elementFromPoint(r.left+5,r.top+5))}),true);
 await click('Asignación de pedidos');const review=await evaluate(()=>document.querySelector('[aria-label="Avance de pesadas por pedido"]').textContent);
 assert.match(review,/Jornada 2026-12-01 · Pesada parcial · Programadas: 3 · Pesadas simuladas: 2 · Pendientes de pesar: 1/);
 assert.match(review,/Pedido PED-TEST · Pesada parcial · Programadas: 3 · Pesadas simuladas: 2 · Pendientes de pesar: 1/);
 assert.match(review,/Tráiler TRAILER-A \(ingresado\) · Pesada completa · Programadas: 2/);
 assert.deepEqual(errors,[]);console.log(`F2_LIVE_FOCUS_BROWSER_PASS: ${width}x${height}, no general scroll, menus hidden and restored, synthetic offline`);
}finally{socket?.close();server.close();if(browser.exitCode===null){const done=new Promise(ok=>browser.once('exit',ok));browser.kill();await done;}const base=resolve(tmpdir())+sep,target=resolve(profile);if(!target.startsWith(base)||!target.slice(base.length).startsWith('aveliza-focus-offline-'))throw Error('temporary path mismatch');await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300});}

// AVZ-EST-04/05/06: la jornada se autoriza antes de consultar, el trabajo sin guardar no se pierde ante un rechazo o
// una recarga y el cambio de jornada no mezcla fechas. Pantalla real en JSDOM con datos sintéticos.
import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';import {boardDriver} from './f2T2BoardDriver.mjs';
process.env.VITE_F2_TRUCK_CONFIRM='true';process.env.VITE_F2_SITE_DAY_READ='true';process.env.VITE_F2_DES_ACTIONS='true';process.env.VITE_F2_T2_MASTERS='true';process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_F2_EVAL_PERSISTENCE='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=f=>{f();return 1};globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {SalesWorkspace}=await server.ssrLoadModule('/src/f2Live/SalesWorkspace.tsx');
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),first='2026-12-01',fresh='2026-12-02',past='2026-11-02',line=id(3),current={user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session:current},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 const store=new Map(),calls=[],receipts=new Map(),revoked=new Set();let days=[first],gate=null,offline=false,saveStatus=200;
 const day=p=>{if(!store.has(p))store.set(p,{revision:0,payload:null});return store.get(p);};
 const answer=async(name,args)=>{
  if(name==='f2_eval_days'){if(offline)throw Error('network');return {data:[...days],error:null,status:200};}
  if(name==='f2_eval_ensure_day'){if(offline)throw Error('network');if(gate)await gate.promise;if(revoked.has(args.p_day))return {data:{open:false},error:null,status:200};if(args.p_day===past)return {data:null,error:{code:'42501'},status:403};if(!days.includes(args.p_day))days.push(args.p_day);return {data:{open:true},error:null,status:200};}
  if(name==='f2_eval_session_load')return {data:{mode:'evaluation',day:args.p_day,...day(args.p_day)},error:null,status:200};
  if(name==='f2_eval_session_receipt')return {data:{mode:'evaluation',found:receipts.has(args.p_request),revision:receipts.get(args.p_request)},error:null,status:200};
  if(name==='f2_eval_session_save'){const net={data:null,error:{code:'',message:'Failed to fetch'},status:0};if(saveStatus==='down')return net;if(saveStatus==='lost'){const d=day(args.p_day);d.payload=args.p_payload;d.revision++;receipts.set(args.p_request,d.revision);return net;}if(saveStatus!==200)return {data:null,error:{code:'42501',message:'EVAL_DENIED'},status:saveStatus};const d=day(args.p_day);d.payload=args.p_payload;d.revision++;receipts.set(args.p_request,d.revision);return {data:{mode:'evaluation',revision:d.revision,replayed:false},error:null,status:200};}
  if(name==='f2_eval_truck_status')return {data:{canConfirm:true,trucks:[]},error:null,status:200};
  if(name==='f2_eval_vehicles')return {data:[],error:null,status:200};
  return {data:null,error:{code:'unexpected'},status:500};
 };
 supabase.rpc=(name,args={})=>{calls.push({name,day:args.p_day??args.p_route_date,held:!!gate});const p=answer(name,args);p.abortSignal=()=>p;return p;};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>name==='f2-delivery-zones-read'?{error:null,data:{delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:'ZONA-QA',status:'available'}))}}:!body.header_id?{error:null,data:{source:'sharepoint_site_date_candidates',site_id:id(20),unknown_site_count:0,delivery_date:body.delivery_date,complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'1',sales_status:'confirmed'}]}}:{error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:'1',zone:'ATE',display_label:'PED-QA',customer_name:'CLIENTE-QA',sales_status:'Confirmado',delivery_date:body.delivery_date??asked,delivery_date_status:'available',lines:[{id:line,product_name:'PRODUCTO-QA',supplier_name:null,bird_type:null,unit:'JABAS',presale_quantity:null,quantity:5,male_quantity:0,female_quantity:0}]}}}}});
 let asked=first;
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),settle=(ms=60)=>act(async()=>{await wait(ms)});
 let setView;function Host(){const [view,v]=React.useState('dispatch');setView=v;return React.createElement(SalesWorkspace,{actor:current.user.id,role:'net09_viewer',view,canPlan:true,onNavigate:v})}
 const text=()=>document.body.textContent;
 const button=t=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===t);
 const click=async t=>act(async()=>{const b=button(t);assert.ok(b,'button '+t);assert.ok(!b.disabled,'disabled '+t);b.click();await wait(40)});
 const setValue=async(el,v)=>act(async()=>{assert.ok(el,'control');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));await wait(40)});
 const dayInput=()=>document.querySelector('input[aria-label="Jornada operacional"]');
 const mount=async()=>{if(root)await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Host)));await settle();};
 const b=boardDriver(act,15);
 const assignQa=async()=>{await settle(120);assert.match(text(),/PED-QA/);await b.addTruck('CAMION-QA');await b.selectTruck('CAMION-QA');await b.crate('JA');await b.partial('CLIENTE-QA',{'Cant.':5});await settle();assert.match(b.delivery('1').textContent,/5 jabas/);};
 const planned=()=>!!b.delivery('1')&&/5 jabas/.test(b.delivery('1').textContent);
 const draft=d=>sessionStorage.getItem('aveliza:eval-draft:'+actor+':'+d);
 const changeTo=async(to,action)=>{await click('Cambiar jornada');await setValue(document.querySelector('input[aria-label="Nueva jornada"]'),to);asked=to;await click(action);await settle(200);};

 // EST-04: mientras la apertura no termina, nada que dependa de la jornada nueva se consulta.
 await mount();let release;gate={promise:new Promise(r=>{release=r})};asked=fresh;calls.length=0;await setValue(dayInput(),fresh);await settle();
 assert.match(text(),/Abriendo la jornada/);
 assert.deepEqual([...new Set(calls.filter(c=>c.day===fresh&&c.name!=='f2_eval_ensure_day').map(c=>c.name))],[],'sin consultas dependientes antes de autorizar');
 assert.equal(button('Guardar evaluación').disabled,true);
 release();gate=null;await settle(250);
 for(const name of ['f2_eval_session_load','f2_eval_ticket_modules','f2_eval_t2_drivers'])assert.ok(calls.some(c=>c.name===name),name+' tras la apertura');
 assert.equal(document.querySelector('[data-f2-day-access]'),null);assert.doesNotMatch(text(),/Sin autorización/);console.log('  ok jornada nueva: se autoriza antes de consultar');
 // Jornada no autorizada y fallo de conexión se distinguen.
 asked=past;await setValue(dayInput(),past);await settle(150);assert.match(document.querySelector('[data-f2-day-access]').textContent,/sin autorización para guardar ni pesar/);
 assert.ok(!calls.some(c=>c.day===past&&['f2_eval_ticket_modules','f2_eval_t2_drivers','f2_eval_load_adjustments'].includes(c.name)));
 offline=true;asked='2026-12-03';await setValue(dayInput(),'2026-12-03');await settle(150);assert.match(document.querySelector('[data-f2-day-access]').textContent,/conexión/);
 offline=false;await click('Reintentar');await settle(200);assert.equal(document.querySelector('[data-f2-day-access]'),null);console.log('  ok distingue jornada no autorizada de fallo de conexión');

 // EST-05: un rechazo al guardar con la jornada aún autorizada no vacía la pantalla.
 asked=first;await setValue(dayInput(),first);await settle(200);saveStatus=403;await assignQa();await click('Guardar evaluación');await settle(150);
 assert.match(text(),/no guardó nada/);assert.ok(planned(),'la asignación sigue en pantalla');assert.equal(day(first).revision,0);assert.ok(draft(first),'copia del pendiente');
 assert.equal(button('Guardar evaluación').disabled,false,'se puede volver a guardar');saveStatus=200;
 console.log('  ok un rechazo no borra lo pendiente');
 // Recarga (o salida de sesión): la copia se ofrece a la misma persona y jornada y se recupera a pedido.
 await mount();asked=first;await setValue(dayInput(),first);await settle(300);
 assert.match(text(),/Hay trabajo sin guardar de esta jornada/);assert.ok(!planned(),'no se aplica solo');await click('Recuperar pendiente');await settle(150);assert.ok(planned());
 if(day(first).revision===0){await click('Guardar evaluación');await settle(150);}assert.equal(day(first).revision,1);assert.equal(day(first).payload.plans.length,1);assert.equal(draft(first),null,'guardado: sin copia');
 console.log('  ok el pendiente se recupera tras recargar y se guarda una sola vez');
 // Revocación efectiva: se retiran los datos de la pantalla y la copia queda solo para la misma persona y jornada.
 saveStatus=403;days=[fresh];await b.addTruck('CAMION-DOS');await settle(100);if(button('Guardar evaluación')&&!button('Guardar evaluación').disabled)await click('Guardar evaluación');await settle(150);
 assert.match(text(),/autorización de esta jornada terminó/);assert.ok(!planned());assert.ok(draft(first),'la copia no se sobrescribe con la pantalla vacía');assert.ok(JSON.parse(draft(first)).payload.trailers.includes('CAMION-DOS'));
 assert.equal(day(first).revision,1);console.log('  ok revocación: se limpia la pantalla sin perder la copia');
 saveStatus=200;days=[first,fresh];

 // EST-06: cambiar de jornada con registros guardados, sin salir y sin mezclar.
 sessionStorage.clear();await mount();asked=first;await setValue(dayInput(),first);await settle(300);assert.ok(planned());assert.equal(dayInput().disabled,true);
 await changeTo(fresh,'Cambiar');assert.equal(dayInput().value,fresh);assert.ok(!planned(),'nada de la jornada anterior');assert.ok(calls.some(c=>c.name==='f2_eval_session_load'&&c.day===fresh));assert.equal(day(first).revision,1);
 console.log('  ok cambio con la jornada guardada');
 // Con cambios pendientes: cancelar, guardar o descartar.
 await setValue(dayInput(),first);asked=first;await settle(300);saveStatus=403;await b.addTruck('CAMION-TRES');await settle(200);
 await click('Cambiar jornada');await setValue(document.querySelector('input[aria-label="Nueva jornada"]'),fresh);assert.match(text(),/cambios sin guardar/);assert.equal(button('Cambiar'),undefined);await click('Cancelar');assert.equal(dayInput().value,first);
 saveStatus=200;const saves=calls.filter(c=>c.name==='f2_eval_session_save').length;await changeTo(fresh,'Guardar y cambiar');
 assert.equal(dayInput().value,fresh);assert.equal(calls.filter(c=>c.name==='f2_eval_session_save').length,saves+1);assert.ok(day(first).payload.trailers.includes('CAMION-TRES'));assert.equal(draft(first),null);assert.equal(day(fresh).revision,0);
 console.log('  ok guardar y cambiar guarda una vez en la jornada anterior');
 await setValue(dayInput(),first);asked=first;await settle(300);saveStatus=403;await b.addTruck('CAMION-CUATRO');await settle(200);const kept=day(first).revision;
 await changeTo(fresh,'Descartar y cambiar');saveStatus=200;assert.equal(dayInput().value,fresh);assert.equal(draft(first),null);assert.equal(day(first).revision,kept);assert.ok(!day(first).payload.trailers.includes('CAMION-CUATRO'));
 console.log('  ok descartar y cambiar no escribe nada');
 // El tablero guarda solo tras cada cambio; Guardar se pulsa únicamente si sigue habilitado.
 const saveNow=async()=>{await settle(120);if(!button('Guardar evaluación').disabled)await click('Guardar evaluación');await settle(150);};
 // Error transitorio: sin respuesta del servidor no se pierde nada ni se duplica.
 const third='2026-12-04',other='2026-12-05',truck=name=>[...document.querySelectorAll('button')].some(x=>(x.getAttribute('aria-label')??x.textContent).includes(name));
 const saveCount=()=>calls.filter(c=>c.name==='f2_eval_session_save').length;
 days=[first,fresh,third,other];sessionStorage.clear();store.clear();saveStatus=200;asked=third;await mount();await setValue(dayInput(),third);await settle(300);
 saveStatus='down';await assignQa();await saveNow();
 assert.ok(planned(),'sin red: la asignación sigue');assert.equal(day(third).revision,0);assert.ok(draft(third));assert.equal(button('Guardar evaluación').disabled,true,'primero el recibo');
 // Vuelve la red: el recibo aclara que no se guardó y el tablero guarda una sola vez.
 saveStatus=200;calls.length=0;await click('Consultar recibo pendiente');await settle(600);
 assert.equal(saveCount(),1,'un solo reenvío');assert.equal(day(third).revision,1);assert.equal(day(third).payload.plans.length,1);assert.equal(draft(third),null);assert.ok(planned());console.log('  ok sin red: se conserva, se consulta el recibo y se guarda una vez');
 // Respuesta perdida: el servidor sí guardó; el recibo lo confirma y no se vuelve a enviar.
 saveStatus='lost';await b.addTruck('CAMION-PERDIDO');await settle(150);if(!button('Guardar evaluación').disabled)await click('Guardar evaluación');await settle(150);
 const sentBefore=saveCount(),landed=day(third).revision;assert.ok(day(third).payload.trailers.includes('CAMION-PERDIDO'));
 await click('Consultar recibo pendiente');await settle(150);assert.match(text(),/Guardado confirmado/);
 saveStatus=200;await click('Consultar revisión');await settle(150);assert.equal(saveCount(),sentBefore,'no se reenvía');assert.equal(day(third).revision,landed);assert.equal(draft(third),null);assert.equal(button('Guardar evaluación').disabled,false);console.log('  ok respuesta perdida: el recibo confirma sin duplicar');
 // Aislamiento del pendiente: otra cuenta y otra jornada no lo reciben.
 saveStatus='down';await b.addTruck('CAMION-PRIVADO');await settle(200);assert.ok(draft(third));const own=draft(third);saveStatus=200;
 const banner=()=>document.querySelector('[data-f2-draft]');
 current.user.id=id(2);asked=third;await mount();await setValue(dayInput(),third);await settle(300);assert.equal(banner(),null,'otra cuenta no ve la copia');assert.ok(!truck('CAMION-PRIVADO'));assert.equal(draft(third),own,'ni la altera');
 current.user.id=actor;asked=other;await mount();await setValue(dayInput(),other);await settle(300);assert.equal(banner(),null,'otra jornada no la ofrece');assert.ok(!truck('CAMION-PRIVADO'));console.log('  ok la copia no pasa a otra cuenta ni a otra jornada');
 // Acceso retirado: la copia no se muestra ni se puede aplicar.
 revoked.add(third);days=[first,fresh,other];asked=third;await mount();await setValue(dayInput(),third);await settle(300);
 assert.ok(!truck('CAMION-PRIVADO'));assert.equal(button('Recuperar pendiente'),undefined);assert.equal(button('Consultar y recuperar')?.disabled??true,true);assert.ok(draft(third),'se conserva para su dueño');console.log('  ok acceso retirado: la copia no se muestra ni se aplica');
 // Pedido que ya no está disponible para la cuenta (otra sede, por ejemplo): no se aplica.
 revoked.delete(third);days=[first,fresh,third,other];const foreign=JSON.parse(own);foreign.base=day(third).revision;foreign.payload={...foreign.payload,plans:foreign.payload.plans.map(x=>({...x,orderId:'999'}))};
 sessionStorage.setItem('aveliza:eval-draft:'+actor+':'+third,JSON.stringify(foreign));sessionStorage.removeItem('aveliza:eval-receipt:'+actor+':'+third);asked=third;await mount();await setValue(dayInput(),third);await settle(300);
 if(!button('Recuperar pendiente')){await click('Consultar y recuperar');await settle(200);}await click('Recuperar pendiente');await settle(150);assert.match(text(),/No se recuperó el pendiente/);assert.ok(!truck('CAMION-PRIVADO'));console.log('  ok un pendiente con pedidos no disponibles no se aplica');
 console.log('AVZ_EST040506_PASS');
}finally{if(root)await act(async()=>root.unmount());if(client)client.auth.stopAutoRefresh?.();await server.close();dom.window.close();}
process.exit(0);

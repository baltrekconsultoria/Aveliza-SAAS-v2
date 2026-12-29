// AVZ-INT-01: pantallas DES-02B conectadas a los contratos candidatos DES-02A mediante el adaptador local de pruebas.
import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';import {boardDriver} from './f2T2BoardDriver.mjs';import {createDesServer} from './desLocalServer.mjs';
Object.assign(process.env,{VITE_F2_TRUCK_CONFIRM:'true',VITE_F2_T2_MASTERS:'true',VITE_F2_DES_ACTIONS:'true',VITE_AUTH_MODE:'supabase',VITE_QA_MODE:'false',VITE_ENABLE_F2_EVAL_PERSISTENCE:'true',VITE_SUPABASE_URL:'https://synthetic.example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_test'});
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement','sessionStorage','localStorage'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=f=>{f();return 1};globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {SalesWorkspace}=await server.ssrLoadModule('/src/f2Live/SalesWorkspace.tsx');
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),day='2026-12-01',line=id(3),route=id(7),current={user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session:current},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 const lineData={quantity:5,male_quantity:0,female_quantity:0};
 const vehicle='t2:'+id(40),driver={id:id(41),name:'Chofer T2 QA'};
 const des=createDesServer({day,actor,siteId:id(50),drivers:[driver],vehicles:[{id:vehicle,plate:'QA-T2-01',capacity:100}]});
 const t1=(name,args)=>name==='t1_ro_routes_by_date_v1'?{error:null,data:{items:[{id:route,code:'R-QA',date:args.p_route_date,purchaseCode:'OC-QA',vehicleId:null,vehicleCode:null,plate:null,status:'scheduled',version:2}],limit:20,offset:0,hasMore:false,navigationLimitReached:false}}:name==='t1_ro_route_detail_v1'?{error:null,data:{id:route,code:'R-QA',status:'scheduled',version:2,purchaseCode:'OC-QA',purchaseStatus:null,supplier:'PROV-QA',vehicleId:null,vehicleCode:null,plate:null,trailer:null,commercialVersion:1,syncedCommercialVersion:1,sourceCommercialVersion:1,lines:[{id:id(9),productCode:'S',product:'PRODUCTO-QA',assigned:5,actual:0,density:8}],linesHasMore:false}}:null;
 const answer=(name,args)=>des.has(name)?des.call(name,args):name==='t1_ro_route_supply_v1'?{status:200,error:null,data:{routeId:route,purchaseOrderId:id(8),routeDate:day,routeStatus:'scheduled',routeVersion:2,destinationId:'9f014d6e-6291-42af-881d-5c583944a275',lines:[{routeLineId:id(9),purchaseOrderItemId:id(10),assignedCrates:0,actualCrates:null}],linesHasMore:false}}:{data:null,error:{code:'unexpected'},status:500};
 supabase.rpc=(name,args)=>{const direct=t1(name,args);if(direct)return direct;const run=()=>Promise.resolve(answer(name,args));return {abortSignal:run,then:(ok,ko)=>run().then(ok,ko)};};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>name==='f2-delivery-zones-read'?{error:null,data:{delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:'ZONA-QA',status:'available'}))}}:body.delivery_date?{error:null,data:{source:'sharepoint_date_candidates',delivery_date:day,complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'1',sales_status:'confirmed'}]}}:{error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:'1',zone:'ATE',display_label:'PED-QA',customer_name:'CLIENTE-QA',sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:line,product_name:'PRODUCTO-QA',supplier_name:null,bird_type:null,unit:'JABAS',presale_quantity:null,...lineData}]}}}}});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 let setView;function Host(){const [view,v]=React.useState('weighing');setView=v;return React.createElement(SalesWorkspace,{actor,role:'net09_viewer',view,canPlan:true,onNavigate:v,physicalScale:false,captureAnnulment:true})}
 const text=()=>document.body.textContent;
 const buttons=()=>[...document.querySelectorAll('button')];
 const find=t=>buttons().find(x=>x.textContent.trim()===t)??buttons().find(x=>x.textContent.trim().startsWith(t));
 const settle=(ms=60)=>act(async()=>{await wait(ms)});
 const click=async t=>{await act(async()=>{const b=typeof t==='string'?find(t):t;assert.ok(b,'button '+t);assert.ok(!b.disabled,'disabled '+(b.textContent||t));b.click();await wait(20)});await settle()};
 const by=label=>document.querySelector('[aria-label="'+label+'"]');
 const setValue=async(el,v)=>act(async()=>{assert.ok(el,'control');const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await wait(15)});
 const mount=async()=>{if(root)await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Host)))};
 const b=boardDriver(act,15);
 const openDay=async()=>{await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await settle(80)};
 const save=async()=>{if(find('Consultar revisión')&&/Revisión: no consultada/.test(text()))await click('Consultar revisión');await click('Guardar evaluación');await settle(120)};
 const desMessage=()=>document.querySelector('[data-f2-des-result]')?.textContent??'';
 const desState=()=>document.querySelector('[data-f2-des-result]')?.getAttribute('data-f2-des-result');
 const actions=name=>des.state.calls.filter(c=>c.name===name);
 const ready=()=>[1,2,3].map(n=>by('Captura balanza '+n)).find(x=>x&&!x.disabled);
 const capture=async(crates,extra)=>{const toggle=[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Balanzas simuladas')).querySelector('input');if(!toggle.checked)await click(toggle);
  for(let i=0;i<30&&!ready();i++)await settle(300);
  await click(ready());await click([...by('Teclado de cantidades').querySelectorAll('button')].find(x=>x.textContent.trim()===String(crates)));await extra?.();await click('AGREGAR A LISTA 1');};
 const rowsOf=()=>[...document.querySelectorAll('[data-f2-coverage-row]')];
 const states=()=>rowsOf().map(r=>r.getAttribute('data-f2-coverage-row'));
 const rowFor=captureId=>document.querySelector('[data-f2-capture="'+captureId+'"]');
 const bind=async(captureId,sourceId)=>{if(sourceId)await setValue(by('Fuente de la pesada '+captureId),sourceId);await click(rowFor(captureId).querySelector('button'));await settle(150);};
 const reserved=()=>Object.values(des.state.ordinary).filter(o=>o.status==='reserved').reduce((n,o)=>n+o.quantity,0);
 const notice=()=>by('Estación de pesaje').querySelector('[role="status"]').textContent;

 const shot=async(name,selectors)=>{const dir=process.env.F2_SHOTS;if(!dir)return;const fs=await import('node:fs');
  for(const i of document.querySelectorAll('input'))i.setAttribute('value',i.value);for(const i of document.querySelectorAll('select'))for(const o of i.options)o.toggleAttribute('selected',o.value===i.value);
  fs.writeFileSync(dir+'/'+name+'.html',selectors.map(q=>document.querySelector(q)?.outerHTML??'<p>sin '+q+'</p>').join(''));};

 // 1 · Programación sin chofer: camión T2 del maestro, asignación y confirmación; ningún paso pide chofer.
 await mount();await openDay();assert.match(text(),/PED-QA/);
 await setValue(by('Vehículo del maestro'),vehicle);await settle();await b.selectTruck('QA-T2-01');await b.crate('JA');await b.partial('CLIENTE-QA',{'Cant.':3});
 await settle(500);await b.press(b.text('Confirmar camión'),'confirmar');await b.press(b.text('Sí, confirmar'),'sí');await settle(400);
 assert.match(text(),/Camión confirmado el/);assert.doesNotMatch(document.querySelector('.f2-live-dispatch').textContent,/Chofer/);
 assert.equal(des.state.payload.trailerVehicles['QA-T2-01'],vehicle);assert.ok(!JSON.stringify(des.state.payload).includes(driver.id),'la programación no guarda chofer');assert.equal(actions('f2_eval_close_load').length,0);
 const planId=des.state.payload.plans[0].id;

 // 2 · Pesada parcial (2 de 3) y dos tickets: el cierre sin chofer se rechaza sin perder datos.
 await act(async()=>setView('weighing'));await settle();
 await capture(2);assert.match(notice(),/Pesada agregada/);
 await save();assert.equal(des.state.payload.captures.length,1);
 const partialState=structuredClone({payload:des.state.payload,revision:des.state.revision,history:des.state.history});
 assert.equal(by('Chofer de QA-T2-01').options.length,2,'el maestro T2 entrega el chofer disponible');assert.equal(actions('f2_eval_t2_drivers').length,1);
 await setValue(by('Motivo de cierre de CLIENTE-QA · PED-QA en QA-T2-01'),'Cliente recogerá el resto mañana');
 await click('Cerrar carga definitiva de QA-T2-01');assert.match(text(),/Seleccione el chofer T2/);assert.equal(actions('f2_eval_close_load').length,0);
 await shot('1-cierre-sin-chofer',['[data-f2-server-close]']);
 // El servidor también lo rechaza.
 const direct=des.call('f2_eval_close_load',{p_day:day,p_expected:des.state.revision,p_request:id(90),p_truck:'QA-T2-01',p_driver:null,p_reasons:{}});assert.equal(direct.error.message,'DES_CLOSE_INVALID');
 assert.equal(des.state.payload.loadClosures,undefined);
 assert.equal(by('Motivo de cierre de CLIENTE-QA · PED-QA en QA-T2-01').value,'Cliente recogerá el resto mañana','el motivo no se pierde');

 // Borrador local: se recupera tras recargar, aislado por usuario y jornada, y advierte si la revisión cambió.
 const draftKey='aveliza:des-draft:'+actor+':bambues:'+day+':QA-T2-01';
 assert.equal(JSON.parse(localStorage.getItem(draftKey)).revision,des.state.revision);
 const otherKey=draftKey.replace(actor,id(99));localStorage.setItem(otherKey,JSON.stringify({revision:1,reasons:{[planId??'']:'DE OTRO USUARIO'}}));
 const reload=async()=>{await mount();await openDay();if(find('Consultar y recuperar'))await click('Consultar y recuperar');await settle(250);await act(async()=>setView('weighing'));await settle(200);};
 await reload();assert.equal(by('Motivo de cierre de CLIENTE-QA · PED-QA en QA-T2-01').value,'Cliente recogerá el resto mañana','borrador recuperado');assert.equal(document.querySelector('[data-f2-stale-draft]'),null,'misma revisión');
 const stored=JSON.parse(localStorage.getItem(draftKey));localStorage.setItem(draftKey,JSON.stringify({...stored,revision:stored.revision-1}));
 await reload();assert.match(document.querySelector('[data-f2-stale-draft]').textContent,/de la revisión/);await shot('borrador-otra-revision',['[data-f2-server-close]']);await click('Motivos revisados de QA-T2-01');assert.equal(document.querySelector('[data-f2-stale-draft]'),null);

 // 3 · Exceso: sin fuente, sin motivo y sin disponibilidad se rechaza; con fuente acreditada y motivo se acepta.
 des.state.sources=[{id:id(60),assignmentId:planId,originRef:'RECEPCION-QA-CORTA',total:0},{id:id(61),assignmentId:planId,originRef:'RECEPCION-QA-OK',total:2}];
 await capture(2,async()=>{await settle(120);assert.match(document.querySelector('[data-f2-excess]').textContent,/Exceso de 1 jaba/);});
 assert.match(notice(),/motivo del exceso/);
 await setValue(by('Motivo del exceso'),'Cliente pidió una jaba más en balanza');await click('AGREGAR A LISTA 1');assert.match(notice(),/Seleccione una fuente/);
 await shot('2-exceso',['[data-f2-excess]']);
 assert.ok(![...by('Fuente del exceso').options].some(o=>o.value===id(60)),'el servidor no ofrece fuentes sin saldo');
 // La disponibilidad cambia en el servidor entre la consulta y el guardado.
 await setValue(by('Fuente del exceso'),id(61));des.state.sources[1].used=2;await click('AGREGAR A LISTA 1');assert.match(notice(),/Pesada agregada/);
 const revisionBefore=des.state.revision;await click('Guardar evaluación');await settle(150);
 assert.equal(des.state.revision,revisionBefore,'guardado rechazado');assert.match(text(),/no tiene disponibilidad suficiente/);assert.match(text(),/DES_EXCESS_AVAILABILITY_UNVERIFIED/);
 assert.match(by('Estación de pesaje').textContent,/4/,'las pesadas siguen en pantalla');
 des.state.sources[1].used=0;await click('Consultar revisión');await settle(100);await save();
 assert.equal(des.state.revision,revisionBefore+1);const excess=des.state.payload.captures[1];
 assert.equal(excess.excessReason,'Cliente pidió una jaba más en balanza');assert.equal(excess.excessSourceId,id(61));assert.equal(excess.crates,2);
 assert.equal(des.call('f2_eval_excess_sources',{p_day:day,p_assignment:planId}).data.find(s=>s.id===id(61)).available,1,'reserva una sola vez');

 // 4 · Ticket: lista guardada, emisión en el servidor, respuesta perdida y repetición sin duplicar.
 const openBox=[...document.querySelectorAll('[data-f2-open-list] input[type="checkbox"]')];assert.equal(openBox.length,2);
 await click(openBox[1]);await click('Emitir ticket de CLIENTE-QA con 1 pesada(s)');await save();assert.equal(des.state.payload.lists.length,1);
 const code=des.state.payload.lists[0].code;await click('Ver ticket '+code);
 assert.equal(document.querySelector('[data-f2-ticket-id]').getAttribute('data-f2-ticket-id'),'provisional');
 // Cobertura: la pesada ya está guardada; sin fuente acreditada no se emite, ni en pantalla ni en el servidor.
 const [c1,c2]=des.state.payload.captures.map(c=>c.id),payloadBefore=JSON.stringify(des.state.payload);await settle(150);
 assert.deepEqual(states(),['pendiente','pendiente']);assert.match(rowFor(c2).textContent,/1 ordinaria, 1 exceso/);assert.match(document.querySelector('[data-f2-coverage]').textContent,/no acredita lotes reales/);
 assert.match(rowFor(c2).querySelector('[data-f2-held-source]').textContent,/Fuente:/,'la fuente ya reservada del exceso se muestra aunque no esté entre las disponibles');
 assert.equal([...by('Módulo del ticket '+code).options].map(o=>o.value).join(),',M1','solo módulos autorizados');
 await setValue(by('Módulo del ticket '+code),'M1');assert.ok(find('Emitir ticket en el servidor de '+code).disabled);assert.match(document.querySelector('[data-f2-emit-blocked]').textContent,/acreditar la fuente/);
 assert.equal(des.call('f2_eval_emit_ticket',{p_day:day,p_expected:des.state.revision,p_request:id(91),p_list:code,p_module:'M1'}).error.message,'DES_TICKET_SOURCE_UNCOVERED');assert.equal(des.state.tickets,0);
 const binds0=()=>actions('f2_eval_bind_synthetic_source').length;
 // Fallo de vinculación: la pesada se conserva; recargar no repite nada y el reintento es del operador.
 await bind(c1,id(61));assert.match(rowFor(c1).textContent,/no tiene disponibilidad suficiente.*DES_ORDINARY_UNAVAILABLE/);assert.equal(JSON.stringify(des.state.payload),payloadBefore);assert.equal(reserved(),0);
 assert.equal(rowFor(c1).querySelector('button').textContent,'Reintentar vinculación');
 let bindsSent=binds0();await reload();await settle(250);assert.deepEqual(states(),['pendiente','pendiente']);assert.equal(binds0(),bindsSent,'recargar no vincula');assert.equal(rowFor(c1).querySelector('button').textContent,'Vincular fuente');
 // Respuesta perdida: la lectura posterior acredita la reserva, sin repetir la solicitud y sin cambiar la revisión.
 des.state.sources[1].total=4;des.state.loseReply.add('f2_eval_bind_synthetic_source');const revision=des.state.revision;await bind(c1,id(61));await settle(200);
 assert.equal(states()[0],'cubierta');assert.equal(des.state.revision,revision);assert.equal(reserved(),2);assert.equal(binds0(),bindsSent+1);
 // Otro equipo: sin almacenamiento local, la cobertura llega solo de la lectura del servidor.
 bindsSent=binds0();const ownDevice={...localStorage};localStorage.clear();sessionStorage.clear();await mount();await openDay();if(find('Consultar y recuperar'))await click('Consultar y recuperar');await settle(250);await act(async()=>setView('weighing'));await settle(200);
 assert.deepEqual(states(),['cubierta','pendiente']);assert.equal(binds0(),bindsSent,'otro equipo no vincula al abrir');assert.equal(reserved(),2,'sin duplicar la reserva');assert.equal(des.state.payload.captures.length,2,'sin duplicar la pesada');
 assert.match(rowFor(c1).querySelector('[data-f2-held-source]').textContent,/Fuente:/);
 // Se vuelve al equipo original: sus borradores de motivos siguen ahi.
 for(const [k,v] of Object.entries(ownDevice))localStorage.setItem(k,v);
 // Lectura fallida: no se presume nada y la consulta se repite a pedido.
 des.state.loseReply.add('f2_eval_synthetic_bindings');await reload();await settle(250);assert.deepEqual(states(),['sin_lectura','sin_lectura']);await click('Reintentar consulta');await settle(200);assert.deepEqual(states(),['cubierta','pendiente']);
 // Competencia por el saldo entre la consulta y la vinculación.
 await settle(150);await setValue(by('Fuente de la pesada '+c2),id(61));des.state.sources[1].used=1;await bind(c2);assert.match(rowFor(c2).textContent,/DES_ORDINARY_UNAVAILABLE/);assert.equal(reserved(),2);
 await shot('cobertura',['[data-f2-coverage]']);
 des.state.sources[1].used=0;await bind(c2);assert.deepEqual(states(),['cubierta','cubierta']);assert.equal(reserved(),3);
 await click('Ver ticket '+code);await setValue(by('Módulo del ticket '+code),'M1');assert.equal(document.querySelector('[data-f2-emit-blocked]'),null);
 // El módulo se deshabilita entre la lectura y la emisión: lo rechaza el servidor.
 des.state.modules=[];await click('Emitir ticket en el servidor de '+code);await settle(200);
 assert.equal(desState(),'rejected');assert.match(desMessage(),/DES_TICKET_MODULE_UNAVAILABLE/);assert.equal(des.state.tickets,0);
 des.state.modules=['M1'];des.state.loseReply.add('f2_eval_emit_ticket');
 await click('Emitir ticket en el servidor de '+code);await settle(200);
 assert.equal(desState(),'uncertain');assert.match(desMessage(),/mismo identificador/);assert.equal(des.state.tickets,1);assert.equal(by('Módulo del ticket '+code).value,'M1','lo escrito se conserva');
 await click('Emitir ticket en el servidor de '+code);await settle(250);
 assert.equal(desState(),'ok');assert.match(desMessage(),/no se duplicó/);assert.equal(des.state.tickets,1,'idempotente');assert.equal(des.state.payload.issuedTickets.length,1);
 const sent=actions('f2_eval_emit_ticket');assert.equal(sent.length,4);assert.deepEqual(sent[2].args,sent[3].args,'mismo p_request y p_expected');
 assert.match(text(),/Ticket emitido por el servidor: QA-M1-1/);assert.equal(find('Emitir ticket en el servidor de '+code),undefined);
 // Seis dígitos solo en el documento: identificador, recibo y correlativo del servidor no cambian.
 assert.deepEqual([des.state.payload.issuedTickets[0].identifier,des.state.payload.issuedTickets[0].correlative],['QA-M1-1','1']);
 // Pesadas: documentada, cargada sin ticket y pendiente de cargar se distinguen.
 const loadState=()=>['[data-f2-to-load]','[data-f2-unticketed]','[data-f2-documented]'].map(q=>document.querySelector(q)?.textContent);
 assert.deepEqual(loadState(),['Pendiente de cargar: 0 jabas','Cargado sin ticket: 1 pesada(s) · 2 jabas','Documentado: 1 pesada(s) · 2 jabas']);
 assert.match(document.querySelector('[data-f2-unticketed-rule]').textContent,/Regla confirmada/);
 const sheet=document.querySelector('[data-f2-ticket]');assert.equal(sheet.querySelector('[data-f2-ticket-id]').getAttribute('data-f2-ticket-id'),'servidor');assert.equal(sheet.querySelector('[data-f2-correlative]').textContent,'000001');assert.match(sheet.textContent,/QA-M1-1/);
 assert.equal(document.querySelectorAll('[data-f2-print]').length,1,'impresión individual');
 assert.match(document.querySelector('[data-f2-correlative-note]').textContent,/presentación propuesta.*QA-M1-1\./);

 await shot('3-ticket-servidor',['[data-f2-ticket]']);
 // 5 · Cierre con chofer válido; el servidor rechaza primero por chofer no disponible y nada se pierde.
 await setValue(by('Chofer de QA-T2-01'),driver.id);
 driver.available=false;await click('Cerrar carga definitiva de QA-T2-01');await settle(200);
 assert.equal(desState(),'rejected');assert.match(desMessage(),/DES_DRIVER_UNAVAILABLE/);assert.ok(localStorage.getItem(draftKey),'el rechazo no borra el borrador');assert.equal(by('Chofer de QA-T2-01').value,driver.id);assert.equal(by('Motivo de cierre de CLIENTE-QA · PED-QA en QA-T2-01').value,'Cliente recogerá el resto mañana');assert.equal(des.state.payload.loadClosures,undefined);
 await setValue(by('Motivo de cierre de CLIENTE-QA · PED-QA en QA-T2-01'),'Jaba adicional pedida en balanza');
 driver.available=true;des.state.loseReply.add('f2_eval_close_load');await click('Cerrar carga definitiva de QA-T2-01');await settle(250);
 assert.equal(desState(),'uncertain');assert.ok(localStorage.getItem(draftKey),'sin confirmación se conserva');
 await click('Cerrar carga definitiva de QA-T2-01');await settle(300);assert.match(desMessage(),/no se duplicó/);assert.equal(des.state.payload.loadClosures.length,1);
 assert.equal(desState(),'ok',desMessage());const closure=des.state.payload.loadClosures[0];
 assert.equal(closure.association.driverId,driver.id);assert.equal(closure.association.plate,'QA-T2-01');assert.deepEqual([closure.lines[0].assigned,closure.lines[0].loaded,closure.lines[0].difference,closure.lines[0].pending],[3,4,1,0]);assert.equal(closure.lines[0].reason,'Jaba adicional pedida en balanza');
 assert.match(text(),/Hoja de carga provisional EVAL-/);assert.equal(document.querySelector('[data-f2-server-close]'),null);
 assert.equal(localStorage.getItem(draftKey),null,'cierre confirmado: borrador eliminado');assert.ok(localStorage.getItem(otherKey),'el de otro usuario no se toca');

 // 6 · Ticket parcial: la pantalla no ofrece autorizar y el servidor tampoco lo admite.
 assert.ok(find('Autorizar salida de QA-T2-01').disabled,'ticket parcial');
 document.querySelector('[data-f2-departure]').setAttribute('open','');await shot('salida-ticket-parcial',['[data-f2-departure]']);
 const partialTicket=des.call('f2_eval_authorize_departure',{p_day:day,p_expected:des.state.revision,p_request:id(91),p_truck:'QA-T2-01'});assert.equal(partialTicket.error.message,'DES_EXIT_TICKET_REQUIRED');
 // La carga cerrada se documenta por completo: segunda lista y segundo ticket.
 await click('Cerrar lista de CLIENTE-QA');await save();assert.equal(des.state.payload.lists.length,2);
 const second=des.state.payload.lists.find(l=>l.code!==code).code;await setValue(by('Módulo del ticket '+second),'M1');await click('Emitir ticket en el servidor de '+second);await settle(250);
 assert.equal(desState(),'ok',desMessage());assert.equal(des.state.tickets,2);assert.ok(!find('Autorizar salida de QA-T2-01').disabled);
 des.state.exitAllowed=false;await click('Autorizar salida de QA-T2-01');await settle(200);
 assert.equal(desState(),'rejected');assert.match(desMessage(),/DES_EXIT_DENIED/);assert.match(text(),/QA-M1-1(?!\d)/,'una denegación de salida no borra la sesión');
 des.state.exitAllowed=true;des.state.loseReply.add('f2_eval_authorize_departure');
 await click('Autorizar salida de QA-T2-01');await settle(250);assert.equal(desState(),'uncertain');
 await click('Autorizar salida de QA-T2-01');await settle(300);assert.match(desMessage(),/no se duplicó/);
 assert.equal(des.state.consumed.reduce((n,c)=>n+c.quantity,0),3,'consumo ordinario una sola vez; el excedente sigue en su reserva');assert.equal(des.state.sources[1].used,3);
 // El estado cerrado vuelve a guardarse sin alterar cierre, ticket ni autorización.
 const frozen=JSON.stringify([des.state.payload.loadClosures,des.state.payload.issuedTickets,des.state.payload.exitAuthorizations]),before=des.state.revision;
 await click('Guardar evaluación');await settle(200);assert.equal(des.state.revision,before+1,text().match(/No se guardó[^.]*/)?.[0]);
 // La base compara jsonb: el orden de las claves no cuenta.
 assert.deepEqual([des.state.payload.loadClosures,des.state.payload.issuedTickets,des.state.payload.exitAuthorizations],JSON.parse(frozen));
 assert.equal(desState(),'ok',desMessage());assert.equal(des.state.payload.exitAuthorizations.length,1);assert.ok(document.querySelector('[data-f2-exit-authorized="QA-T2-01"]'));

 assert.equal(find('Preparar autorización (simulación)'),undefined,'en modo servidor no hay simulación');document.querySelector('[data-f2-departure]').setAttribute('open','');
 await shot('4-salida-autorizada',['[data-f2-departure]']);
 // 7 · Recarga: cierre, motivo, ticket, autorización, chofer y exceso se recuperan del estado persistido simulado.
 const persisted=JSON.stringify(des.state.payload),binds=actions('f2_eval_bind_synthetic_source').length;
 await mount();await openDay();if(find('Consultar y recuperar'))await click('Consultar y recuperar');await settle(250);await act(async()=>setView('weighing'));await settle(150);
 assert.match(text(),/Hoja de carga provisional EVAL-/);assert.match(text(),/Salida autorizada/);assert.match(text(),/Ticket emitido por el servidor: QA-M1-1/);
 assert.match(document.querySelector('[data-f2-departure]').textContent,/Chofer T2 QA/);assert.equal(by('Motivo de la diferencia de PED-QA en QA-T2-01').value,'Jaba adicional pedida en balanza');
 await click('Ver ticket '+code);assert.match(document.querySelector('[data-f2-ticket]').textContent,/QA-M1-1/);
 assert.equal(JSON.stringify(des.state.payload),persisted,'recargar no escribe');
 assert.deepEqual(states(),['cubierta','cubierta']);assert.equal(actions('f2_eval_bind_synthetic_source').length,binds,'tras la salida no se vuelve a vincular');
 assert.ok(des.state.calls.every(c=>!/t1_/.test(c.name)));
 // 8 · Faltante: cierre con 2 de 3, pendiente 1 y motivo, recuperados tras recargar.
 Object.assign(des.state,structuredClone(partialState),{ordinary:{},consumed:[],tickets:0,modules:[]});des.state.requests.clear();sessionStorage.clear();des.state.sources[1].used=0;
 await mount();await openDay();if(find('Consultar y recuperar'))await click('Consultar y recuperar');await settle(250);await act(async()=>setView('weighing'));await settle(200);
 await setValue(by('Chofer de QA-T2-01'),driver.id);await click('Cerrar carga definitiva de QA-T2-01');assert.match(text(),/Indique el motivo de 1 diferencia/);
 assert.match(document.querySelector('[data-f2-server-close]').textContent,/asignadas 3 · cargadas 2 · 1 pendientes/);
 await setValue(by('Motivo de cierre de CLIENTE-QA · PED-QA en QA-T2-01'),'Jaba no despachada por el cliente');await click('Cerrar carga definitiva de QA-T2-01');await settle(250);
 assert.equal(desState(),'ok',desMessage());const short=des.state.payload.loadClosures[0].lines[0];assert.deepEqual([short.difference,short.pending],[-1,1]);
 assert.equal(des.state.payload.plans[0].crates,3,'la cantidad asignada no se reescribe');
 // Ticket inexistente impide autorizar; con la lista vacía de módulos no se puede emitir.
 const only=des.state.payload.captures[0].id;await settle(200);await bind(only,id(61));assert.deepEqual(states(),['cubierta']);
 assert.ok(find('Autorizar salida de QA-T2-01').disabled,'sin ticket');assert.equal(des.call('f2_eval_authorize_departure',{p_day:day,p_expected:des.state.revision,p_request:id(92),p_truck:'QA-T2-01'}).error.message,'DES_EXIT_TICKET_REQUIRED');
 await click('Cerrar lista de CLIENTE-QA');await save();
 const last=des.state.payload.lists[0].code;assert.match(document.querySelector('[data-f2-modules-status]').textContent,/No hay módulos habilitados/);assert.ok(find('Emitir ticket en el servidor de '+last).disabled);assert.equal(by('Módulo del ticket '+last).options.length,1);
 des.state.modules=['M1'];await reload();await settle(200);assert.deepEqual(states(),['cubierta'],'cobertura recuperada del servidor');assert.equal(reserved(),2);
 await setValue(by('Módulo del ticket '+last),'M1');await click('Emitir ticket en el servidor de '+last);await settle(250);assert.equal(desState(),'ok',desMessage());
 await click('Autorizar salida de QA-T2-01');await settle(250);assert.equal(desState(),'ok',desMessage());assert.equal(des.state.payload.exitAuthorizations.length,1,'el pendiente justificado no bloquea');
 await mount();await openDay();if(find('Consultar y recuperar'))await click('Consultar y recuperar');await settle(250);await act(async()=>setView('weighing'));await settle(150);
 assert.equal(by('Motivo de la diferencia de PED-QA en QA-T2-01').value,'Jaba no despachada por el cliente');assert.match(document.querySelector('[data-f2-departure]').textContent,/pendiente/i);
 console.log('F2_INT01_DES_PASS: programming without driver, close rejected without driver, excess with accredited source and reason, excess rejected on availability, idempotent ticket, close with driver, departure authorization, reload, pending quantity kept, local drafts, uncertain results, authorized modules, coverage read from the server on reload and from another device, no automatic re-binding, explicit retry, competition, ticket guard');
}finally{if(root)await act(async()=>root.unmount());await client?.removeAllChannels?.();await server.close();setTimeout(()=>process.exit(process.exitCode??0),200);}

import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_F2_EVAL_PERSISTENCE='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=f=>{f();return 1};globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {SalesWorkspace}=await server.ssrLoadModule('/src/f2Live/SalesWorkspace.tsx');
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),day='2026-12-01',line=id(3),route=id(7),current={user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session:current},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 let saved=null,revision=0,lineData={};
 const t1=(name,args)=>name==='t1_ro_routes_by_date_v1'?{error:null,data:{items:[{id:route,code:'R-QA',date:args.p_route_date,purchaseCode:'OC-QA',vehicleId:null,vehicleCode:null,plate:null,status:'scheduled',version:2}],limit:20,offset:0,hasMore:false,navigationLimitReached:false}}:name==='t1_ro_route_detail_v1'?{error:null,data:{id:route,code:'R-QA',status:'scheduled',version:2,purchaseCode:'OC-QA',purchaseStatus:null,supplier:'PROV-QA',vehicleId:null,vehicleCode:null,plate:null,trailer:null,commercialVersion:1,syncedCommercialVersion:1,sourceCommercialVersion:1,lines:[{id:id(9),productCode:'S',product:'PRODUCTO-QA',assigned:5,actual:0,density:8}],linesHasMore:false}}:null;
 supabase.rpc=(name,args)=>t1(name,args)??({abortSignal:async()=>name==='f2_eval_session_load'?{data:{mode:'evaluation',day,revision,payload:saved},error:null,status:200}:name==='f2_eval_session_save'?(saved=args.p_payload,revision++,{data:{mode:'evaluation',revision,replayed:false},error:null,status:200}):name==='t1_ro_route_supply_v1'?{status:200,error:null,data:{routeId:route,purchaseOrderId:id(8),routeDate:day,routeStatus:'scheduled',routeVersion:2,destinationId:'9f014d6e-6291-42af-881d-5c583944a275',lines:[{routeLineId:id(9),purchaseOrderItemId:id(10),assignedCrates:0,actualCrates:null}],linesHasMore:false}}:{data:null,error:{code:'unexpected'},status:500}});
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>name==='f2-delivery-zones-read'?{error:null,data:{delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:'ZONA-QA',status:'available'}))}}:body.delivery_date?{error:null,data:{source:'sharepoint_date_candidates',delivery_date:day,complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'1',sales_status:'confirmed'}]}}:{error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:'1',display_label:'PED-QA',customer_name:'CLIENTE-QA',sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:line,product_name:'PRODUCTO-QA',supplier_name:null,bird_type:null,unit:'JABAS',presale_quantity:null,...lineData}]}}}}});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 let setView,physical=false,annulment=false;function Host(){const [view,v]=React.useState('weighing');setView=v;return React.createElement(SalesWorkspace,{actor,role:'net09_viewer',view,canPlan:true,onNavigate:v,physicalScale:physical,captureAnnulment:annulment})}
 const text=()=>document.body.textContent;
 const find=t=>[...document.querySelectorAll('button')].filter(x=>!x.closest('[aria-label="Estación de pesaje"]')).find(x=>x.textContent.trim()===t||x.textContent.trim().startsWith(t));
 const click=async t=>act(async()=>{const b=find(t);assert.ok(b,'button '+t);assert.ok(!b.disabled,'disabled '+t);b.click();await wait(15)});
 const setValue=async(el,v)=>act(async()=>{assert.ok(el,'control');const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await wait(15)});
 const mount=async()=>{if(root)await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Host)))};
 const prepare=async()=>{await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});assert.match(text(),/PED-QA/);await setValue(document.querySelector('input[aria-label="Nueva referencia de tráiler"]'),'CAMION-QA');await click('Agregar tráiler');await click('CLIENTE-QA');await click('Preparar asignación a CAMION-QA');await setValue(document.querySelector('select[aria-label="Línea para asignación parcial"]'),line);await setValue(document.querySelector('select[aria-label="Tipo de jaba parcial"]'),'JA')};
 const assign=async n=>{await setValue(document.querySelector('input[aria-label="Jabas de asignación parcial"]'),String(n));await click('Confirmar asignación')};
 const pad=async digits=>{for(const d of digits)await click(d);await click('Confirmar')};
 const fresh=async data=>{saved=null;revision=0;lineData=data;await mount()};
 // Campos independientes: Cantidad no se suma a M/H; vacío significa sin pedido; se rechaza el exceso
 await fresh({quantity:5,male_quantity:3,female_quantity:2});await prepare();await assign(6);assert.match(text(),/confirma 5 jabas/);assert.doesNotMatch(text(),/Inconsistencia|preparada en esta sesión/);
 await fresh({quantity:0,male_quantity:3,female_quantity:2});await prepare();await assign(6);assert.match(text(),/confirma 5 jabas/);
 await fresh({quantity:null,male_quantity:null,female_quantity:null});await prepare();await assign(5);assert.match(text(),/no tiene una cantidad confirmada positiva/);
 // Recorrido completo: Cantidad general y pedidos M/H (Cantidad 0 o no informada)
 for(const [name,data] of [['cantidad',{quantity:5,male_quantity:0,female_quantity:0}],['M/H con cantidad 0',{quantity:0,male_quantity:3,female_quantity:2}],['M/H con cantidad no informada',{quantity:null,male_quantity:3,female_quantity:2}]]){
  const sexed=data.male_quantity>0;
  await fresh(data);assert.match(text(),/Cree una asignación/);
  await prepare();await assign(5);assert.match(text(),/Asignación de 5 jabas preparada/,name);
  await act(async()=>setView('weighing'));
  assert.doesNotMatch(text(),/Sin asignaciones en esta sesión/);assert.match(text(),/Pulse «Seleccionar»/);await click('Seleccionar CLIENTE-QA');assert.doesNotMatch(text(),/Sin cliente marcado/);
  // Origen manual (destino Bambúes verificado por contrato de ruta)
  const routeSelect=document.querySelector('select[aria-label="Línea de ruta de origen"]');assert.ok(routeSelect,'route lines reach the origins editor '+name);await setValue(routeSelect,[...routeSelect.options].find(o=>o.value).value);await setValue(document.querySelector('input[aria-label="Jabas del origen"]'),'5');
  if(sexed){await setValue(document.querySelector('input[aria-label="Machos del origen"]'),'3');await setValue(document.querySelector('input[aria-label="Hembras del origen"]'),'2')}
  await click('Verificar destino y agregar');assert.match(text(),/Origen agregado/,name);
  await click('Activar lecturas simuladas');await act(async()=>{await wait(1500)});
  await click('Editar Jabas');await pad('2');
  const capturar=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Capturar BAL-01'));assert.ok(capturar&&!capturar.disabled,'capture enabled '+name);
  await act(async()=>{capturar.click();await wait(20)});
  assert.match(text(),/Pesada simulada · 2 jabas/,name);assert.match(text(),/PROV-QA/);assert.match(text(),/Pendiente de pesar: 3 jabas/);
  await click('Consultar revisión');assert.match(text(),/Ya puede guardar/);await click('Guardar evaluación');
  assert.equal(revision,1);assert.equal(saved.plans.length,1);assert.equal(saved.origins.length,1);assert.equal(saved.captures.length,1);assert.equal(saved.captures[0].source,'simulator');assert.equal(saved.captures[0].crates,2);assert.equal(saved.captures[0].originId,saved.origins[0].id);
  if(sexed){assert.equal(saved.plans[0].male,3);assert.equal(saved.plans[0].female,2)}
  await mount();await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});
  await click('Consultar y recuperar');await act(async()=>setView('weighing'));
  await click('Seleccionar CLIENTE-QA');assert.match(text(),/CLIENTE-QA/);assert.match(text(),/Programadas: 5 jabas/);assert.match(text(),/Pendiente de pesar: 3 jabas/);assert.match(text(),/Pesada simulada · 2 jabas/);assert.match(text(),/PROV-QA/);assert.doesNotMatch(text(),/Sin asignaciones en esta sesión/);
 }
 // Límite acumulado por pedido/línea/componente; UND no equivale a JABAS; recuperación fail-closed
 const again=async n=>{const b=find('CLIENTE-QA');if(b&&!b.disabled){await click('CLIENTE-QA');await click('Preparar asignación a CAMION-QA')}await setValue(document.querySelector('select[aria-label="Línea para asignación parcial"]'),line);await setValue(document.querySelector('select[aria-label="Tipo de jaba parcial"]'),'JA');await assign(n)};
 await fresh({quantity:0,male_quantity:3,female_quantity:2});await prepare();await assign(3);assert.match(text(),/preparada en esta sesión/);
 await again(3);assert.match(text(),/ya hay 3 asignadas/);assert.doesNotMatch(text(),/Asignación de 3 jabas preparada[\s\S]*Asignación de 3 jabas preparada/);
 await again(2);assert.match(text(),/Asignación de 2 jabas preparada/);await again(1);assert.match(text(),/ya hay 5 asignadas/);
 await fresh({quantity:5,male_quantity:0,female_quantity:0});await prepare();await assign(3);await again(3);assert.match(text(),/ya hay 3 asignadas/);await again(2);assert.match(text(),/Asignación de 2 jabas preparada/);
 await fresh({unit:'UND',quantity:0,male_quantity:3,female_quantity:2});await prepare();await assign(5);assert.match(text(),/UND no equivale a jabas/);
 const mk=(i,crates,male,female)=>({id:'plan-'+i,orderId:'1',lineId:line,trailer:'CAMION-QA',crate:'JA',crates,male,female,position:i});
 await fresh({quantity:0,male_quantity:3,female_quantity:2});saved={plans:[mk(1,3,3,0),mk(2,3,0,2)],captures:[],history:[],trailers:['CAMION-QA'],origins:[]};revision=1;await mount();
 await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});await click('Consultar y recuperar');assert.match(text(),/No se recuperó/);assert.doesNotMatch(text(),/Asignación en sesión/);
 saved={plans:[mk(1,3,3,0),mk(2,2,0,2)],captures:[],history:[],trailers:['CAMION-QA'],origins:[]};await mount();
 await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});await click('Consultar y recuperar');assert.doesNotMatch(text(),/No se recuperó/);assert.match(text(),/Revisión: 1/);
 // Balanza física (conector local simulado): evidencia, origen diferenciado, sin duplicado, guardado y recuperación
 let kg=120.4,up=true;const hardware=[[1,'COM5',5003],[2,'COM3',5005],[3,'COM13',5013]];
 globalThis.fetch=async url=>{assert.equal(url,'http://127.0.0.1:18768/api/pesos');if(!up)throw Error('down');return {ok:true,json:async()=>({ok:true,modo:'REAL_SOLO_LECTURA_LABORATORIO',balanzas:hardware.map(([balanza,com,tcp])=>({balanza,com,tcp,estabilidadVerificada:false,fresco:true,conexion:'conectado',estadoVisual:'recibiendo',pesoActualKg:kg,ultimaLectura:new Date().toISOString(),edadMs:10}))})}};
 await fresh({quantity:5,male_quantity:0,female_quantity:0});await prepare();await assign(5);await act(async()=>setView('weighing'));await click('Seleccionar CLIENTE-QA');assert.doesNotMatch(text(),/BALANZA FÍSICA/);
 physical=true;await act(async()=>setView('dispatch'));await act(async()=>setView('weighing'));assert.match(text(),/BALANZA FÍSICA/);
 for(let i=0;i<14;i++)await act(async()=>{await wait(500)});assert.match(text(),/Lectura consistente/);assert.ok(find('Registrar pesada física').disabled);
 const check=document.querySelector('section[aria-label="Balanza física"] input[type="checkbox"]');await act(async()=>{check.click();await wait(20)});
 await setValue(document.querySelector('input[aria-label="Jabas de la pesada física"]'),'2');assert.equal(document.querySelector('input[aria-label="Tara de la pesada física"]'),null);await click('Registrar pesada física');
 assert.match(text(),/PESADA FÍSICA · 2 jabas/);assert.match(text(),/kg físicos/);assert.match(text(),/Pendiente de pesar: 3 jabas/);
 for(let i=0;i<5;i++)await act(async()=>{await wait(500)});assert.match(text(),/descargue la balanza/);assert.ok(find('Registrar pesada física').disabled,'no duplicate before unload');
 await click('Consultar revisión');await click('Guardar evaluación');assert.equal(saved.captures.length,1);assert.equal(saved.captures[0].source,'hardware');assert.equal(saved.captures[0].physical.stability,'not_verified');assert.equal(saved.captures[0].physical.operatorConfirmed,true);assert.ok(saved.captures[0].physical.samples>=6);
 await mount();await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});await click('Consultar y recuperar');await act(async()=>setView('weighing'));await click('Seleccionar CLIENTE-QA');assert.match(text(),/PESADA FÍSICA · 2 jabas/);
 up=false;for(let i=0;i<4;i++)await act(async()=>{await wait(500)});assert.match(text(),/sin conexión/);assert.ok(find('Registrar pesada física').disabled);
 // Compras: ajuste de carga frente a la guia, persistido; orden de salida de camiones
 physical=false;globalThis.fetch=async()=>{throw Error('unexpected network')};await fresh({quantity:5,male_quantity:0,female_quantity:0});await prepare();await assign(2);
 await act(async()=>setView('purchases'));await act(async()=>{await wait(60)});
 const press=async label=>{const b=document.querySelector('button[aria-label^="'+label+'"]');assert.ok(b,label);await act(async()=>{b.click();await wait(30)});};
 await press('Registrar recepción');await setValue(document.querySelector('input[aria-label="Jabas recibidas 1"]'),'4');await click('Guardar recepción');assert.match(text(),/5 programadas · 0 declaradas · 4 recibidas/);
 await press('Configurar jabas');await setValue(document.querySelector('select[aria-label="Tipo de jaba 1"]'),'JA');await click('Guardar jabas');assert.match(text(),/JA: por determinar/);
 await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Nueva referencia de tráiler"]'),'CAMION-2');await click('Agregar tráiler');
 await act(async()=>{document.querySelector('button[aria-label="Retrasar salida de CAMION-QA"]').click();await wait(20)});
 await click('Consultar revisión');await click('Guardar evaluación');assert.deepEqual(saved.trailers,['CAMION-2','CAMION-QA']);assert.deepEqual(saved.trailerEvents.map(e=>e.type),['received','mix']);assert.equal(saved.trailerEvents[0].lines[0].crates,4);assert.equal(saved.trailerEvents[1].mix[0].type,'JA');assert.equal(saved.plans[0].position,1);
 await mount();await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});await click('Consultar y recuperar');await act(async()=>setView('purchases'));await act(async()=>{await wait(60)});assert.match(text(),/5 programadas · 0 declaradas · 4 recibidas/);assert.match(text(),/JA: por determinar/);
 // En la pantalla de traileres cada registro se conserva sin pulsar Guardar.
 await press('Guía');await setValue(document.querySelector('input[aria-label="Número de guía"]'),'G-9');await click('Guardar guía');await act(async()=>{await wait(60)});assert.equal(saved.trailerEvents.at(-1).number,'G-9');
 await press('Cerrar tráiler');await click('Confirmar cierre');await act(async()=>{await wait(60)});assert.equal(saved.trailerEvents.at(-1).type,'close');
 // Al recargar y entrar a la pantalla se recupera solo, ya cerrado.
 await mount();await act(async()=>setView('purchases'));await setValue(document.querySelector('input[aria-label="Jornada operacional de tráilers"]'),day);await act(async()=>{await wait(120)});assert.match(text(),/Cerrado/);assert.match(text(),/Guía G-9/);
 // Con todo guardado se puede cambiar de jornada: la otra empieza vacia y al volver se recupera lo mismo.
 const dateInput=()=>document.querySelector('input[aria-label="Jornada operacional de tráilers"]');assert.equal(dateInput().disabled,false);
 const events=JSON.stringify(saved.trailerEvents);
 await setValue(dateInput(),'2026-12-02');await act(async()=>{await wait(60)});assert.doesNotMatch(text(),/Guía G-9/);assert.equal(JSON.stringify(saved.trailerEvents),events);
 await setValue(dateInput(),day);await act(async()=>{await wait(150)});assert.match(text(),/Guía G-9/);assert.match(text(),/Cerrado/);assert.equal(JSON.stringify(saved.trailerEvents),events);
 await act(async()=>setView('weighing'));assert.match(text(),/Salida 2 · tráiler CAMION-QA/);
 // Zonas de entrega: agrupacion y asignacion del saldo de una zona completa
 await fresh({quantity:5,male_quantity:0,female_quantity:0});await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(900)});
 await setValue(document.querySelector('input[aria-label="Nueva referencia de tráiler"]'),'CAMION-ZONA');await click('Agregar tráiler');await click('ZONA-QA · 1 pedido(s)');
 await setValue(document.querySelector('select[aria-label="Tráiler para la zona"]'),'CAMION-ZONA');await setValue(document.querySelector('select[aria-label="Tipo de jaba para la zona"]'),'JA');await click('Asignar saldo de la zona');
 assert.match(text(),/1 asignación\(es\) creada\(s\) en CAMION-ZONA/);
 // Arrastre tactil de la zona completa hasta un camion: preselecciona y pide confirmar.
 {const handle=document.querySelector('[aria-label="Arrastrar zona ZONA-QA"]'),card=document.querySelector('[data-assignment-truck="CAMION-ZONA"]');assert.ok(handle&&card);handle.setPointerCapture=()=>{};handle.hasPointerCapture=()=>false;const before=document.elementFromPoint;document.elementFromPoint=()=>card;
 const fire=async type=>act(async()=>{const e=new window.MouseEvent(type,{bubbles:true,clientX:5,clientY:5,button:0});Object.defineProperty(e,'pointerId',{value:7});Object.defineProperty(e,'pointerType',{value:'touch'});handle.dispatchEvent(e);await wait(15)});
 await fire('pointerdown');await fire('pointermove');await fire('pointerup');document.elementFromPoint=before;assert.match(text(),/Zona sobre CAMION-ZONA/);}
await click('Asignar saldo de la zona');assert.match(text(),/0 asignación\(es\)/);
 await act(async()=>setView('weighing'));assert.match(text(),/ZONA-QA · Salida 1/);
 // Anulacion: la captura se conserva, deja de contar y queda registrada con motivo
 annulment=true;await fresh({quantity:5,male_quantity:0,female_quantity:0});await prepare();await assign(2);await act(async()=>setView('weighing'));await click('Activar lecturas simuladas de balanza');await click('Seleccionar CLIENTE-QA');
 await act(async()=>{await wait(1500)});await click('Editar Jabas');await pad('2');
 const takes=()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Capturar BAL-')&&!b.disabled);
 await act(async()=>takes().click());assert.match(text(),/1 registrada\(s\) · 0 anulada\(s\)/);
 await click('Anular pesada');await click('Confirmar anulación');assert.match(text(),/Indique el motivo/);
 await setValue(document.querySelector('input[aria-label="Motivo de anulación"]'),'lectura errada');await click('Confirmar anulación');assert.match(text(),/1 registrada\(s\) · 1 anulada\(s\)/);assert.match(text(),/ANULADA · lectura errada/);
 await click('Editar Jabas');await pad('2');await act(async()=>takes().click());assert.match(text(),/Sustituye a una anulada/);
 await click('Cerrar lista de CLIENTE-QA');assert.match(text(),/TKT-20261201-01 · CLIENTE-QA · cerrada/);assert.match(text(),/En TKT-20261201-01, ya cerrada: anularla requiere Supervisor Logístico/);assert.equal([...document.querySelectorAll('button')].filter(b=>b.textContent==='Anular pesada').length,0);
 await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Capacidad en jabas de CAMION-QA"]'),'1');assert.match(text(),/superan la capacidad de 1\. No bloquea/);
 await click('Consultar revisión');await click('Guardar evaluación');assert.equal(saved.captures.length,2);assert.equal(saved.annulments.length,1);assert.equal(saved.annulments[0].captureId,saved.captures[0].id);assert.equal(saved.captures[1].replacesCaptureId,saved.captures[0].id);assert.deepEqual(saved.lists[0].captureIds,[saved.captures[1].id]);assert.equal(saved.trailerCapacity['CAMION-QA'],1);
 await mount();await act(async()=>setView('dispatch'));await setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await wait(40)});await click('Consultar y recuperar');await act(async()=>setView('weighing'));assert.match(text(),/TKT-20261201-01/);assert.match(text(),/1 anulada\(s\)/);
 // Cierre de carga: hoja provisional guardada y sin mas pesadas.
 await click('Cerrar carga de CAMION-QA');await click('Confirmar cierre de CAMION-QA');assert.match(text(),/Hoja de carga provisional CARGA-20261201-01/);
 await click('Consultar revisión');await click('Guardar evaluación');assert.equal(saved.loadClosures.length,1);assert.deepEqual(saved.loadClosures[0].captureIds,[saved.captures[1].id]);
 console.log('F2_WEIGHING_FLOW_PASS: quantity and M/H orders, origin, simulated capture, save and recover; supervised physical capture; load adjustment, truck order and zone assignment');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}

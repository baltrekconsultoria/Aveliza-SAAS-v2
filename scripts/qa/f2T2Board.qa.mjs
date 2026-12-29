/** AVZ-T2: conversiones, saldo por unidad de origen, tablero, capacidad, confirmación y contrato de pesadas. Datos sintéticos. */
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
import {boardDriver} from './f2T2BoardDriver.mjs';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_F2_TRUCK_CONFIRM='true';process.env.VITE_ENABLE_F2_EVAL_PERSISTENCE='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=f=>{f();return 1};globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
let root,client;
try{
 const load=path=>server.ssrLoadModule('/src/f2Live/'+path);
 const {planningCrates,splitCrates}=await load('crateEquivalence.ts'),{lineDemand,lineLimit,checkLineLimits}=await load('lineLimits.ts'),m=await load('t2Assignment.ts');
 const line=(id,extra)=>({id,product_name:'PRODUCTO-QA',supplier_name:'PROVEEDOR-QA',bird_type:null,unit:'JABAS',quantity:0,male_quantity:0,female_quantity:0,presale_quantity:null,...extra});
 // Conversiones: la gallina puede venir como proveedor y su tipo en el ave; el pavo impar redondea hacia arriba.
 assert.equal(planningCrates(13,'UND','PRODUCTO-QA','Doble','GALLINA'),3);assert.equal(planningCrates(11,'UND','GALLINA ROJA'),2);
 assert.equal(planningCrates(11,'UND','Vivo','ROJA'),2);assert.equal(planningCrates(13,'UND','Cerrado','Doble'),3);assert.equal(planningCrates(5,'UND','Vivo','POLLO'),null);
 assert.match(lineDemand(line('ar',{unit:'UND',male_quantity:4,product_name:'Vivo',bird_type:'ROJA'})).reason,/macho\/hembra/);
 assert.equal(planningCrates(8,'UND','PAVO'),4);assert.equal(planningCrates(7,'UND','PRODUCTO-QA',null,'PAVO'),4);assert.equal(planningCrates(5,'KG','GALLINA DOBLE'),null);
 assert.deepEqual(splitCrates([7,5],'UND','GALLINA DOBLE'),[2,0],'repartir entre proveedores no suma jabas');
 const hens=line('h',{unit:'UND',quantity:12,supplier_name:'GALLINA',bird_type:'Doble'});
 assert.deepEqual(lineDemand(hens),{load:{m:0,h:0,s:12},divisor:6});assert.equal(lineLimit(hens).total,2);
 const odd=line('p',{unit:'UND',male_quantity:5,female_quantity:3,supplier_name:'PAVO'});
 assert.deepEqual(lineDemand(odd),{load:{m:5,h:3,s:0},divisor:2});assert.deepEqual(lineLimit(odd),{total:5,male:3,female:2});
 assert.equal(lineDemand(line('o',{unit:'KG',quantity:40})),null,'los kilos no van a camiones');
 assert.match(lineDemand(line('c',{unit:'UND',quantity:9,product_name:'POLLO-QA'})).reason,/sin equivalencia confirmada/);
 assert.equal(lineDemand(line('z',{quantity:null,male_quantity:null,female_quantity:null})),null);
 // Pollo en unidades: densidad de la compra, por componente; varias o ninguna densidad no se eligen.
 const chicken=extra=>line('q',{unit:'UND',male_quantity:10,female_quantity:5,product_name:'POLLO-QA',...extra});
 assert.deepEqual(lineDemand(chicken({purchase_densities:[8]})),{load:{m:10,h:5,s:0},divisor:8});assert.deepEqual(lineLimit(chicken({purchase_densities:[8]})),{total:3,male:2,female:1});
 assert.match(lineDemand(chicken({purchase_densities:[8,9]})).reason,/Varias densidades de compra \(8, 9\)/);
 assert.match(lineDemand(chicken({purchase_densities:[]})).reason,/Sin densidad de compra/);
 assert.equal(lineDemand(line('h2',{unit:'UND',quantity:12,supplier_name:'GALLINA',bird_type:'Doble',purchase_densities:[8]})).divisor,6,'la gallina conserva su regla');
 // Saldo en unidades de origen: 7 y 5 gallinas ocupan 2 y 1 jabas sin perder unidades ni dejar saldo artificial.
 const create=(c,fields)=>({id:c.trailer+'-'+c.line.id,orderId:c.orderId,lineId:c.line.id,trailer:c.trailer,...fields}),open=()=>false;
 const first=m.applyLoads([], [{trailer:'A',orderId:'o1',line:hens,load:{m:0,h:0,s:7}}],create,open);assert.equal(first.plans[0].crates,2);
 const second=m.applyLoads(first.plans,[{trailer:'B',orderId:'o1',line:hens,load:{m:0,h:0,s:5}}],create,open);assert.equal(second.plans[1].crates,1);
 assert.equal(m.loadTotal(m.balanceOf(m.demandOf(hens),second.plans,'o1','h')),0);
 assert.equal(checkLineLimits(second.plans,()=>hens),null,'el límite se controla en unidades');
 assert.match(m.applyLoads(second.plans,[{trailer:'C',orderId:'o1',line:hens,load:{m:0,h:0,s:1}}],create,open),/supera/);
 assert.match(m.applyLoads(second.plans,[{trailer:'A',orderId:'o1',line:hens,load:noLoadOf(1)}],create,()=>true),/pesadas/);
 function noLoadOf(s){return {m:0,h:0,s};}
 assert.equal(m.splitExtra(second.plans,'o1','h',m.demandOf(hens)),1,'7 y 5 gallinas ocupan una jaba más que 12 juntas');
 // Pavos repartidos: saldo por sexo en unidades y redondeo por camión.
 const male=m.applyLoads([],[{trailer:'A',orderId:'o1',line:odd,load:{m:1,h:0,s:0}}],create,open);assert.equal(male.plans[0].crates,1);assert.equal(male.plans[0].male,1);
 const rest=m.applyLoads(male.plans,[{trailer:'B',orderId:'o1',line:odd,load:{m:4,h:3,s:0}}],create,open);assert.equal(rest.plans[1].crates,4);
 assert.equal(m.loadTotal(m.balanceOf(m.demandOf(odd),rest.plans,'o1','p')),0);assert.equal(checkLineLimits(rest.plans,()=>odd),null);
 assert.equal(m.splitExtra(rest.plans,'o1','p',m.demandOf(odd)),0);
 assert.match(m.applyLoads(rest.plans,[{trailer:'C',orderId:'o1',line:odd,load:{m:1,h:0,s:0}}],create,open),/supera/);
 // Editar una asignación existente mantiene unidades, jabas y desglose al día (gallina, pavo y pollo con densidad).
 const consistent=(p,d)=>{assert.equal(p.crates,m.cratesOf(p.units,d));assert.equal(p.male??0,Math.ceil(p.units.m/d));assert.equal(p.female??0,Math.ceil(p.units.h/d));};
 const hd=m.demandOf(hens),reduced=m.editCrates(second.plans,second.plans[0],hd,1);consistent(reduced,6);assert.deepEqual(reduced.units,{m:0,h:0,s:6});
 assert.match(m.editCrates(second.plans,second.plans[0],hd,3),/supera/);
 const freed=second.plans.map(p=>p.id===reduced.id?reduced:p);assert.match(m.editCrates(freed,freed[1],hd,2),/supera/);
 const grown=m.editCrates(freed,freed[0],hd,2);consistent(grown,6);assert.equal(grown.units.s,7);
 assert.equal(checkLineLimits(freed.map(p=>p.id===grown.id?grown:p),()=>hens),null);
 const noted=m.editSex(second.plans,second.plans[0],hd,'M',1);consistent(noted,6);assert.equal(noted.crates,2);assert.equal(m.loadTotal(noted.units),7,'anotar macho no cambia las unidades');
 assert.equal(checkLineLimits(second.plans.map(p=>p.id===noted.id?noted:p),()=>hens),null);
 assert.match(m.editSex(second.plans,second.plans[0],hd,'M',3),/no corresponde/);
 const pd=m.demandOf(odd),less=m.editSex(rest.plans,rest.plans[1],pd,'M',1);consistent(less,2);assert.deepEqual([less.units,less.crates],[{m:2,h:3,s:0},3]);
 const back=rest.plans.map(p=>p.id===less.id?less:p),more=m.editSex(back,back[1],pd,'M',2);consistent(more,2);assert.equal(more.units.m,4);
 assert.match(m.editSex(rest.plans,rest.plans[1],pd,'M',3),/supera/);assert.match(m.editCrates(rest.plans,rest.plans[1],pd,3),/desglose/);
 assert.match(m.editSex(male.plans,male.plans[0],pd,'M',0),/Retirar/);
 const fowl=chicken({purchase_densities:[8]}),cd=m.demandOf(fowl),loaded=m.applyLoads([],[{trailer:'A',orderId:'o1',line:fowl,load:{m:10,h:5,s:0}}],create,open);
 const half=m.editSex(loaded.plans,loaded.plans[0],cd,'M',1);consistent(half,8);assert.deepEqual([half.units,half.crates],[{m:8,h:5,s:0},2]);
 const whole=m.editSex([half],half,cd,'M',2);consistent(whole,8);assert.equal(whole.units.m,10,'el último macho completa las 10 aves');
 const gone=m.applyLoads(loaded.plans,[{trailer:'A',orderId:'o1',line:fowl,load:{m:0,h:0,s:0}}],create,open);assert.deepEqual(gone.plans,[]);
 // Una asignación previa sin unidades las adquiere al editarse.
 const old={id:'v',orderId:'o1',lineId:'h',trailer:'A',crates:2,male:null,female:null};consistent(m.editCrates([old],old,hd,1),6);
 // La confirmación aceptada queda en su posición; lo anotado mientras tanto va después.
 assert.deepEqual(m.insertConfirmation([{sequence:1,a:'antes'},{sequence:2,a:'mientras'}],{sequence:2,a:'confirmación'}).map(e=>[e.sequence,e.a]),[[1,'antes'],[2,'confirmación'],[3,'mientras']]);
 // Contrato de pesadas: solo camiones confirmados, con su orden de salida y de entrega.
 const history=[{action:m.CONFIRM_ACTION,reason:'B',at:'2026-12-01T10:00:00Z'}];
 const contract=m.confirmedTruckContract(['A','B'],second.plans,history);
 assert.deepEqual(contract.map(t=>[t.truck,t.departure]),[['B',2]]);assert.deepEqual(contract[0].deliveries[0].lines[0].units,{m:0,h:0,s:5});

 // Pantalla
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {SalesWorkspace}=await load('SalesWorkspace.tsx');
 const day='2026-12-01',current={user:{id:'actor',role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session:current},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 // Servidor sintético de evaluación: el modo decide qué ocurre con el guardado que confirma un camión.
 let stored={revision:0,payload:null},mode='ok',release=null,canConfirm=true,others=[];const receipts=new Map(),confirmSaves=[];
 const confirms=payload=>(payload?.history??[]).filter(e=>e.action===m.CONFIRM_ACTION).length;
 const answer=async(name,p)=>{
  if(name==='f2_eval_session_load')return {data:{mode:'evaluation',day:p.p_day,...stored},error:null};
  if(name==='f2_eval_session_receipt')return {data:{mode:'evaluation',found:receipts.has(p.p_request),revision:receipts.get(p.p_request)},error:null};
  // Lectura restringida del maestro: el servidor ya entrega solo camiones activos con id, placa y capacidad.
  if(name==='f2_eval_vehicles')return {data:[{id:'vehicle-qa',plate:'QA-001',capacity:0},{id:'vehicle-qb',plate:'QA-002',capacity:140}],error:null};
  if(name==='f2_eval_truck_status')return {data:{canConfirm,trucks:others},error:null};
  if(name!=='f2_eval_session_save')return {data:null,error:{code:'unexpected'}};
  const confirming=confirms(p.p_payload)>confirms(stored.payload);
  if(confirming){confirmSaves.push(p.p_request);
   if(mode==='reject')return {data:null,error:{code:'23514',message:'EVAL_CONFIRM_BALANCE'}};
   if(mode==='taken')return {data:null,error:{code:'23514',message:'EVAL_TRUCK_TAKEN'}};
   if(mode==='lost')return {data:null,error:{code:'',message:'sin conexión'}};
   if(mode==='hold')await new Promise(resolve=>release=resolve);}
  stored={revision:stored.revision+1,payload:structuredClone(p.p_payload)};receipts.set(p.p_request,stored.revision);
  if(confirming&&mode==='lost-saved')return {data:null,error:{code:'',message:'sin conexión'}};
  return {data:{mode:'evaluation',revision:stored.revision},error:null};
 };
 supabase.rpc=(name,params)=>{const reply=answer(name,params);reply.abortSignal=()=>reply;return reply;};
 const orders={'1':[line('l1',{male_quantity:3,female_quantity:2})],'2':[line('l2',{unit:'UND',quantity:12,supplier_name:'GALLINA',bird_type:'Doble'}),line('l3',{unit:'KG',quantity:40})],'3':[line('l4',{quantity:4})],'4':[line('l5',{unit:'KG',quantity:25})],'5':[line('l6',{quantity:6})]};
 // AVZ-T2-14: estado comercial original; solo el anulado queda fuera de la asignación.
 const statuses={'2':'Pre-venta','3':'Pendiente','5':'Anulado'};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>name==='f2-delivery-zones-read'?{error:null,data:{delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:id==='3'||id==='5'?null:'ZONA-QA',status:id==='3'||id==='5'?'empty':'available'}))}}:body.delivery_date?{error:null,data:{source:'sharepoint_date_candidates',delivery_date:day,complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:Object.keys(orders).map(header_id=>({header_id,sales_status:'confirmed'}))}}:{error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:body.header_id,zone:'ATE',display_label:'PED-'+body.header_id,customer_name:'CLIENTE-'+body.header_id,sales_status:statuses[body.header_id]??'Confirmado',delivery_date:day,delivery_date_status:'available',lines:orders[body.header_id]}}}}});
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(SalesWorkspace,{actor:'actor',view:'dispatch',canPlan:true,onNavigate:()=>{}})));
 const b=boardDriver(act,15),body=()=>document.body.textContent;
 const view=async name=>act(async()=>root.render(React.createElement(SalesWorkspace,{actor:'actor',view:name,canPlan:true,onNavigate:()=>{}})));
 const weighingClients=()=>document.querySelector('[aria-label="Estación de pesaje"]').textContent;
 // AVZ-PES-18: lo sin confirmar se ve en Destino, pero no entra en listas ni es pulsable.
 const weighable=()=>[...document.querySelectorAll('[aria-label^="Lista "],[data-f2-truck-orders] button:not([data-f2-draft-line])')].map(x=>x.textContent).join('|');
 await b.setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await new Promise(r=>setTimeout(r,900));});
 const columns=['Zonas de despacho','Pedidos de clientes','Camiones T2','Detalle del camión'];
 columns.forEach(name=>assert.ok(document.querySelector('[aria-label="'+name+'"]'),name));
 assert.match(body(),/Ficticio 1\(ficticio · evaluación\)/);
 const zones=document.querySelector('[aria-label="Zonas de despacho"]').textContent;assert.ok(zones.indexOf('ZONA-QA')<zones.indexOf('Zona no informada'),'pendientes al final');assert.match(zones,/Pendiente de clasificación/);
 assert.match(body(),/Las líneas en KG salen del stock de brasa/);assert.doesNotMatch(body(),/Unidad KG/);
 assert.ok(document.querySelector('[data-order-card="2"]'),'pedido mixto visible');assert.equal(document.querySelector('[data-order-card="4"]'),null,'pedido solo en KG fuera de la asignación');
 // AVZ-T2-13: el tipo de jaba es una referencia opcional; se asigna sin elegirlo y no se inventa uno ni su tara.
 await b.press(b.byLabel('Arrastrar zona ZONA-QA'),'zona');await b.selectTruck('Ficticio 1');assert.doesNotMatch(body(),/Elija primero el tipo de jaba/);
 assert.match(b.delivery('1').textContent,/5 jabas/,'la selección por clic asigna sin tipo de jaba');
 await b.press(b.text('Deshacer última asignación'),'deshacer');assert.equal(b.delivery('1'),null);
 await b.drag(b.byLabel('Arrastrar zona ZONA-QA'),b.truckCard('Ficticio 1'));
 await act(async()=>{await new Promise(r=>setTimeout(r,400));});
  assert.match(b.delivery('2').textContent,/2 jabas/,'un pedido en preventa se asigna');
 assert.match(document.querySelector('[data-order-card="3"]').textContent,/Estado comercial: Pendiente \(referencia; no impide asignar\)/);
 assert.match(body(),/pedidos están en preventa o pendientes de confirmación comercial/);assert.match(body(),/1 anulado\(s\) o cancelado\(s\) no se pueden asignar/);
 const voided=document.querySelector('[data-order-card="5"]');assert.match(voided.textContent,/Anulado.*no se puede asignar/);assert.equal(b.byLabel('Arrastrar pedido CLIENTE-5'),undefined,'el anulado no se puede arrastrar');assert.equal(b.delivery('5'),null);
 await b.selectTruck('Ficticio 2');await b.partial('CLIENTE-3',{'Cant.':1});assert.match(b.delivery('3').textContent,/1 jabas/,'un pedido pendiente admite asignación parcial');
 await b.press(b.text('Deshacer última asignación'),'deshacer');assert.equal(b.delivery('3'),null);await b.selectTruck('Ficticio 1');
 assert.ok(stored.payload?.plans?.length>0&&stored.payload.plans.every(x=>x.crate===''),'persistida sin tipo de jaba ni tara inventados');
 assert.match(b.delivery('1').textContent,/5 jabas/);assert.match(b.delivery('2').textContent,/2 jabas/);
 assert.equal(document.querySelector('[data-order-card="1"]'),null,'lo asignado por completo se oculta');assert.equal(document.querySelector('[data-order-card="2"]'),null,'los kilos no dejan saldo pendiente');
 // Ajuste táctil: devolver al saldo y repartir gallinas entre camiones.
 await b.press(b.byLabel('Ajustar pedido de CLIENTE-2'),'ajustar');await b.fill({Doble:7});
 assert.match(b.delivery('2').textContent,/Doble 7 und/);assert.match(b.delivery('2').textContent,/2 jabas/);
 await b.selectTruck('Ficticio 4');await b.partial('CLIENTE-2',{Doble:9});
 assert.match(b.delivery('2').textContent,/Doble 5 und/,'no permite superar el saldo');assert.match(b.delivery('2').textContent,/1 jabas/);
 await b.press(b.text('Deshacer última asignación'),'deshacer');assert.equal(b.delivery('2'),null);
 // Capacidad: alerta con nominal, carga y exceso, sin bloquear la confirmación.
 await b.selectTruck('Ficticio 1');await b.setValue(document.querySelector('input[aria-label="Capacidad en jabas de Ficticio 1"]'),'6');
 assert.match(body(),/Excede la capacidad: nominal 6 jabas, asignadas 7, exceso 1\./);assert.equal(b.text('Confirmar camión').disabled,false);
 await b.press(b.byLabel('Quitar pedido de CLIENTE-2'),'quitar');assert.doesNotMatch(body(),/Excede la capacidad/);
 // Se confirma con exceso: 5 jabas en un camión de 4.
 await b.setValue(document.querySelector('input[aria-label="Capacidad en jabas de Ficticio 1"]'),'4');assert.match(body(),/nominal 4 jabas, asignadas 5, exceso 1/);
 // Confirmación definitiva por camión.
 const settle=()=>act(async()=>{await new Promise(r=>setTimeout(r,150));});
 const confirm=async()=>{await b.press(b.text('Confirmar camión'),'confirmar');assert.match(body(),/No podrá editarse después/);await b.press(b.text('Sí, confirmar'),'sí');await settle();};
 const editable=()=>{assert.doesNotMatch(body(),/Camión confirmado el/);assert.equal(b.byLabel('Ajustar pedido de CLIENTE-1').disabled,false);};
 await settle();
 // La sesión falla antes de enviar: no queda «Confirmando».
 const session=supabase.auth.getSession;supabase.auth.getSession=async()=>{throw Error('sesión no disponible')};
 await confirm();editable();assert.match(body(),/No se envió la confirmación/);assert.equal(confirmSaves.length,0);
 supabase.auth.getSession=session;
 // Rechazo del servidor: nada queda confirmado, sigue editable y se explica el motivo.
 mode='reject';await confirm();editable();assert.match(body(),/otro operador ya confirmó/);
 await view('weighing');assert.doesNotMatch(weighable(),/CLIENTE-1/,'rechazo fuera de pesaje');assert.ok(document.querySelector('[data-f2-unconfirmed]'),'visible como sin confirmar');await view('dispatch');
 // Sin respuesta y sin recibo: se consulta lo guardado antes de permitir otra confirmación.
 mode='lost';await confirm();await settle();editable();assert.match(body(),/no registró la confirmación/);
 // Mientras responde: «Confirmando», sin segunda confirmación ni cambios.
 const sent=confirmSaves.length;mode='hold';await confirm();
 assert.match(body(),/Confirmando Ficticio 1/);assert.doesNotMatch(body(),/Camión confirmado el/);assert.equal(b.text('Confirmar camión'),undefined);
 assert.ok(b.byLabel('Ajustar pedido de CLIENTE-1').disabled);assert.equal(confirmSaves.length,sent+1,'una sola solicitud');
 await view('weighing');assert.doesNotMatch(weighable(),/CLIENTE-1/,'solicitud pendiente fuera de pesaje');await view('dispatch');
 mode='ok';await act(async()=>{release();await new Promise(r=>setTimeout(r,150));});
 assert.match(body(),/Camión confirmado el/);assert.equal(confirms(stored.payload),1);assert.equal(b.byLabel('Ajustar pedido de CLIENTE-1'),undefined);assert.equal(b.byLabel('Quitar pedido de CLIENTE-1'),undefined);
 await view('weighing');assert.match(weighingClients(),/CLIENTE-1/,'confirmación reconocida alimenta la estación');await view('dispatch');
 await b.selectTruck('Ficticio 2');await b.selectTruck('Ficticio 1');assert.ok(b.text('Deshacer última asignación').disabled);
 await b.drag(b.byLabel('Cambiar orden de entrega de CLIENTE-1'),b.truckCard('Ficticio 2'));assert.ok(b.delivery('1'),'un camión confirmado no cede entregas');assert.match(body(),/confirmado/);
 await b.press(b.byLabel('Arrastrar pedido CLIENTE-2'),'pedido');await b.selectTruck('Ficticio 1');assert.match(body(),/Ficticio 1 está confirmado: la planificación no se modifica aquí; los ajustes de cantidad los registra el pesador autorizado/);
 // Otro camión sigue disponible: la entrega completa puede trasladarse entre camiones sin confirmar.
 // La selección sigue armada: tocar un camión abierto asigna.
 await b.selectTruck('Ficticio 2');
 assert.match(b.delivery('2').textContent,/2 jabas/);
 await b.drag(b.byLabel('Cambiar orden de entrega de CLIENTE-2'),b.truckCard('Ficticio 3'));assert.match(b.delivery('2').textContent,/2 jabas/);assert.match(document.querySelector('[aria-label="Detalle del camión"] h3').textContent,/Ficticio 3/);
 // Camión compartido: lo de otro operador ocupa el camión e impide confirmarlo.
 const refresh=async()=>{await settle();await b.press(b.text('Actualizar camiones'),'actualizar');await settle();};
 others=[{truck:'Ficticio 3',crates:4,confirmed:false}];await refresh();
 assert.match(body(),/Incluye 4 jabas de otros operadores/);assert.match(body(),/No se puede confirmar: otro operador tiene 4 jabas/);assert.equal(b.text('Confirmar camión'),undefined);
 others=[{truck:'Ficticio 3',crates:4,confirmed:true}];await refresh();
 assert.match(body(),/CONFIRMADO POR OTRO OPERADOR/);assert.match(body(),/Retire o traslade sus asignaciones/);assert.equal(b.text('Confirmar camión'),undefined);
 others=[{truck:'Ficticio 4',crates:3,confirmed:true}];await refresh();
 await b.drag(b.byLabel('Cambiar orden de entrega de CLIENTE-2'),b.truckCard('Ficticio 4'));
 assert.match(body(),/Otro operador confirmó ese camión: no admite más carga/);assert.match(document.querySelector('[aria-label="Detalle del camión"] h3').textContent,/Ficticio 3/);
 others=[];await refresh();
 // Sin asignación de operador o supervisor en la jornada no se ofrece confirmar.
 canConfirm=false;await refresh();
 assert.match(body(),/su usuario no tiene esa asignación/);assert.equal(b.text('Confirmar camión'),undefined);
 canConfirm=true;await refresh();
 // El servidor rechaza si otro confirmó el mismo camión entre la consulta y la confirmación.
 mode='taken';await confirm();assert.doesNotMatch(body(),/Confirmando/);assert.match(body(),/otro operador ya confirmó ese camión/);assert.equal(confirms(stored.payload),1);
 // Sin respuesta pero ya guardado: el recibo lo acredita y el camión queda confirmado.
 await settle();mode='lost-saved';await confirm();await settle();
 assert.match(body(),/Camión confirmado el/);assert.equal(confirms(stored.payload),2);
 // Vehículo del maestro sin capacidad informada: se identifica por su id y no calcula exceso.
 const pick=document.querySelector('select[aria-label="Vehículo del maestro"]');assert.match(pick.textContent,/QA-001 · Capacidad no configurada/);assert.match(pick.textContent,/QA-002 · 140 jabas/);
 await b.setValue(pick,'vehicle-qa');await settle();
 assert.match(b.truckCard('QA-001').textContent,/0 jabas · Capacidad no configurada/);
 assert.equal(stored.payload.trailerVehicles?.['QA-001'],'vehicle-qa');
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await view('dispatch');
 await b.setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await new Promise(r=>setTimeout(r,1200));});
 await view('weighing');assert.match(weighingClients(),/CLIENTE-1/,'recarga recupera el camión confirmado');assert.match(weighingClients(),/CLIENTE-2/,'recarga recupera el recibo confirmado');
 console.log('F2_T2_BOARD_PASS: conversions, source-unit balance, four columns, KG excluded, capacity alert, shared trucks, per-truck confirmation, weighing contract');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close();}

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
 // Conversiones: la gallina puede venir como proveedor y su tipo en el ave; el pavo impar queda pendiente.
 assert.equal(planningCrates(13,'UND','PRODUCTO-QA','Doble','GALLINA'),3);assert.equal(planningCrates(11,'UND','GALLINA ROJA'),2);
 assert.equal(planningCrates(8,'UND','PAVO'),4);assert.equal(planningCrates(7,'UND','PRODUCTO-QA',null,'PAVO'),null);assert.equal(planningCrates(5,'KG','GALLINA DOBLE'),null);
 assert.deepEqual(splitCrates([7,5],'UND','GALLINA DOBLE'),[2,0],'repartir entre proveedores no suma jabas');
 const hens=line('h',{unit:'UND',quantity:12,supplier_name:'GALLINA',bird_type:'Doble'});
 assert.deepEqual(lineDemand(hens),{load:{m:0,h:0,s:12},divisor:6});assert.equal(lineLimit(hens).total,2);
 assert.match(lineDemand(line('p',{unit:'UND',male_quantity:3,female_quantity:2,supplier_name:'PAVO'})).reason,/impar/);
 assert.match(lineDemand(line('o',{unit:'KG',quantity:40})).reason,/KG sin equivalencia/);
 assert.equal(lineDemand(line('z',{quantity:null,male_quantity:null,female_quantity:null})),null);
 // Saldo en unidades de origen: 7 y 5 gallinas ocupan 2 y 1 jabas sin perder unidades ni dejar saldo artificial.
 const create=(c,fields)=>({id:c.trailer+'-'+c.line.id,orderId:c.orderId,lineId:c.line.id,trailer:c.trailer,...fields}),open=()=>false;
 const first=m.applyLoads([], [{trailer:'A',orderId:'o1',line:hens,load:{m:0,h:0,s:7}}],create,open);assert.equal(first.plans[0].crates,2);
 const second=m.applyLoads(first.plans,[{trailer:'B',orderId:'o1',line:hens,load:{m:0,h:0,s:5}}],create,open);assert.equal(second.plans[1].crates,1);
 assert.equal(m.loadTotal(m.balanceOf(m.demandOf(hens),second.plans,'o1','h')),0);
 assert.equal(checkLineLimits(second.plans,()=>hens),null,'el límite se controla en unidades');
 assert.match(m.applyLoads(second.plans,[{trailer:'C',orderId:'o1',line:hens,load:{m:0,h:0,s:1}}],create,open),/supera/);
 assert.match(m.applyLoads(second.plans,[{trailer:'A',orderId:'o1',line:hens,load:noLoadOf(1)}],create,()=>true),/pesadas/);
 function noLoadOf(s){return {m:0,h:0,s};}
 const turkeys=line('t',{unit:'UND',male_quantity:4,female_quantity:2,supplier_name:'PAVO'});
 assert.match(m.applyLoads([],[{trailer:'A',orderId:'o1',line:turkeys,load:{m:3,h:0,s:0}}],create,open),/2 en 2/);
 // Contrato de pesadas: solo camiones confirmados, con su orden de salida y de entrega.
 const history=[{action:m.CONFIRM_ACTION,reason:'B',at:'2026-12-01T10:00:00Z'}];
 const contract=m.confirmedTruckContract(['A','B'],second.plans,history);
 assert.deepEqual(contract.map(t=>[t.truck,t.departure]),[['B',2]]);assert.deepEqual(contract[0].deliveries[0].lines[0].units,{m:0,h:0,s:5});

 // Pantalla
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {SalesWorkspace}=await load('SalesWorkspace.tsx');
 const day='2026-12-01',current={user:{id:'actor',role:'authenticated',is_anonymous:false},access_token:'synthetic'};
 supabase.auth.getSession=async()=>({data:{session:current},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 // Servidor sintético de evaluación: el modo decide qué ocurre con el guardado que confirma un camión.
 let stored={revision:0,payload:null},mode='ok',release=null;const receipts=new Map(),confirmSaves=[];
 const confirms=payload=>(payload?.history??[]).filter(e=>e.action===m.CONFIRM_ACTION).length;
 const answer=async(name,p)=>{
  if(name==='f2_eval_session_load')return {data:{mode:'evaluation',day:p.p_day,...stored},error:null};
  if(name==='f2_eval_session_receipt')return {data:{mode:'evaluation',found:receipts.has(p.p_request),revision:receipts.get(p.p_request)},error:null};
  if(name!=='f2_eval_session_save')return {data:null,error:{code:'unexpected'}};
  const confirming=confirms(p.p_payload)>confirms(stored.payload);
  if(confirming){confirmSaves.push(p.p_request);
   if(mode==='reject')return {data:null,error:{code:'23514',message:'EVAL_CONFIRM_BALANCE'}};
   if(mode==='lost')return {data:null,error:{code:'',message:'sin conexión'}};
   if(mode==='hold')await new Promise(resolve=>release=resolve);}
  stored={revision:stored.revision+1,payload:structuredClone(p.p_payload)};receipts.set(p.p_request,stored.revision);
  if(confirming&&mode==='lost-saved')return {data:null,error:{code:'',message:'sin conexión'}};
  return {data:{mode:'evaluation',revision:stored.revision},error:null};
 };
 supabase.rpc=(name,params)=>{const reply=answer(name,params);reply.abortSignal=()=>reply;return reply;};
 const orders={'1':[line('l1',{male_quantity:3,female_quantity:2})],'2':[line('l2',{unit:'UND',quantity:12,supplier_name:'GALLINA',bird_type:'Doble'}),line('l3',{unit:'KG',quantity:40})],'3':[line('l4',{quantity:4})]};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>name==='f2-delivery-zones-read'?{error:null,data:{delivery_date:body.delivery_date,zones:body.header_ids.map(id=>({header_id:id,zone:id==='3'?null:'ZONA-QA',status:id==='3'?'empty':'available'}))}}:body.delivery_date?{error:null,data:{source:'sharepoint_date_candidates',delivery_date:day,complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates:Object.keys(orders).map(header_id=>({header_id,sales_status:'confirmed'}))}}:{error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:body.header_id,display_label:'PED-'+body.header_id,customer_name:'CLIENTE-'+body.header_id,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:orders[body.header_id]}}}}});
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(SalesWorkspace,{actor:'actor',view:'dispatch',canPlan:true,onNavigate:()=>{}})));
 const b=boardDriver(act,15),body=()=>document.body.textContent;
 await b.setValue(document.querySelector('input[aria-label="Jornada operacional"]'),day);await act(async()=>{await new Promise(r=>setTimeout(r,900));});
 const columns=['Zonas de despacho','Pedidos de clientes','Camiones T2','Detalle del camión'];
 columns.forEach(name=>assert.ok(document.querySelector('[aria-label="'+name+'"]'),name));
 assert.match(body(),/Ficticio 1\(ficticio · evaluación\)/);
 const zones=document.querySelector('[aria-label="Zonas de despacho"]').textContent;assert.ok(zones.indexOf('ZONA-QA')<zones.indexOf('Zona no informada'),'pendientes al final');assert.match(zones,/Pendiente de clasificación/);
 assert.match(body(),/no asignable: Unidad KG sin equivalencia en jabas/);assert.match(body(),/Cant\. 40 KG/);
 // Sin tipo de jaba no se inventa uno.
 await b.press(b.byLabel('Arrastrar zona ZONA-QA'),'zona');await b.selectTruck('Ficticio 1');assert.match(body(),/Elija primero el tipo de jaba/);
 await b.crate('JA');await b.drag(b.byLabel('Arrastrar zona ZONA-QA'),b.truckCard('Ficticio 1'));
 assert.match(b.delivery('1').textContent,/5 jabas/);assert.match(b.delivery('2').textContent,/2 jabas/);
 assert.equal(document.querySelector('[data-order-card="1"]'),null,'lo asignado por completo se oculta');assert.ok(document.querySelector('[data-order-card="2"]'),'una línea sin equivalencia sigue visible');
 // Ajuste táctil: devolver al saldo y repartir gallinas entre camiones.
 await b.press(b.byLabel('Ajustar pedido de CLIENTE-2'),'ajustar');await b.fill({Doble:7});
 assert.match(b.delivery('2').textContent,/Doble 7 und/);assert.match(b.delivery('2').textContent,/2 jabas/);
 await b.selectTruck('Ficticio 4');await b.partial('CLIENTE-2',{Doble:9});
 assert.match(b.delivery('2').textContent,/Doble 5 und/,'no permite superar el saldo');assert.match(b.delivery('2').textContent,/1 jabas/);
 await b.press(b.text('Deshacer última asignación'),'deshacer');assert.equal(b.delivery('2'),null);
 // Capacidad: alerta y bloquea la confirmación mientras exista exceso.
 await b.selectTruck('Ficticio 1');await b.setValue(document.querySelector('input[aria-label="Capacidad en jabas de Ficticio 1"]'),'6');
 assert.match(body(),/Excede la capacidad en 1 jabas/);assert.ok(b.text('Confirmar camión').disabled);
 await b.press(b.byLabel('Quitar pedido de CLIENTE-2'),'quitar');assert.doesNotMatch(body(),/Excede la capacidad/);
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
 // Sin respuesta y sin recibo: se consulta lo guardado antes de permitir otra confirmación.
 mode='lost';await confirm();await settle();editable();assert.match(body(),/no registró la confirmación/);
 // Mientras responde: «Confirmando», sin segunda confirmación ni cambios.
 const sent=confirmSaves.length;mode='hold';await confirm();
 assert.match(body(),/Confirmando Ficticio 1/);assert.doesNotMatch(body(),/Camión confirmado el/);assert.equal(b.text('Confirmar camión'),undefined);
 assert.ok(b.byLabel('Ajustar pedido de CLIENTE-1').disabled);assert.equal(confirmSaves.length,sent+1,'una sola solicitud');
 mode='ok';await act(async()=>{release();await new Promise(r=>setTimeout(r,150));});
 assert.match(body(),/Camión confirmado el/);assert.equal(confirms(stored.payload),1);assert.equal(b.byLabel('Ajustar pedido de CLIENTE-1'),undefined);assert.equal(b.byLabel('Quitar pedido de CLIENTE-1'),undefined);
 await b.selectTruck('Ficticio 2');await b.selectTruck('Ficticio 1');assert.ok(b.text('Deshacer última asignación').disabled);
 await b.drag(b.byLabel('Cambiar orden de entrega de CLIENTE-1'),b.truckCard('Ficticio 2'));assert.ok(b.delivery('1'),'un camión confirmado no cede entregas');assert.match(body(),/confirmado/);
 await b.press(b.byLabel('Arrastrar pedido CLIENTE-2'),'pedido');await b.selectTruck('Ficticio 1');assert.match(body(),/Ficticio 1 está confirmado y no admite cambios/);
 // Otro camión sigue disponible: la entrega completa puede trasladarse entre camiones sin confirmar.
 // La selección sigue armada: tocar un camión abierto asigna.
 await b.selectTruck('Ficticio 2');
 assert.match(b.delivery('2').textContent,/2 jabas/);
 await b.drag(b.byLabel('Cambiar orden de entrega de CLIENTE-2'),b.truckCard('Ficticio 3'));assert.match(b.delivery('2').textContent,/2 jabas/);assert.match(document.querySelector('[aria-label="Detalle del camión"] h3').textContent,/Ficticio 3/);
 // Sin respuesta pero ya guardado: el recibo lo acredita y el camión queda confirmado.
 await settle();mode='lost-saved';await confirm();await settle();
 assert.match(body(),/Camión confirmado el/);assert.equal(confirms(stored.payload),2);
 console.log('F2_T2_BOARD_PASS: conversions, source-unit balance, four columns, capacity block, per-truck confirmation, weighing contract');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close();}

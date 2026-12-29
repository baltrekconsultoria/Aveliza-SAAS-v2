// AVZ-T2-12: lectura única de densidades al terminar la carga, reintento acotado de lo fallido, y jornada cambiante. Respuestas simuladas; sin red.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
let root;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');
 // Auth opens a BroadcastChannel when `window` exists; unclosed, it keeps Node alive after the last assertion.
 supabase.auth.broadcastChannel?.close();
 const {usePurchaseDensities}=await server.ssrLoadModule('/src/f2Live/useSharedTrucks.ts');
 const {loadDensities,densityStatus}=await server.ssrLoadModule('/src/f2Live/purchaseDensityLoader.ts');
 const {setEnabledDays}=await server.ssrLoadModule('/src/f2Live/authorizedDayScope.ts');
 setEnabledDays(['2026-12-01','2026-12-02']);

 // --- Estados de una línea: un fallo temporal nunca se confunde con "sin densidad" ---
 assert.equal(densityStatus([9],false),'valid');
 assert.equal(densityStatus([7,9],false),'ambiguous');
 assert.equal(densityStatus([],false),'unavailable');
 assert.equal(densityStatus(undefined,false),'pending');
 assert.equal(densityStatus(undefined,true),'failed');

 // --- Cargador puro con puertos simulados ---
 const ids=n=>Array.from({length:n},(_,i)=>'o'+(i+1));
 const mk=(record,read=async()=>[])=>{const calls=[];let sleeps=[];return {calls,get sleeps(){return sleeps},ports:{current:()=>true,sleep:async ms=>{sleeps.push(ms);},record:async(d,b)=>{calls.push([...b]);return record(b,calls.length);},read}};};
 {const h=mk(()=>({failed:[]}));const out=await loadDensities(h.ports,'2026-12-01',[...ids(85),...ids(5)]);
  assert.deepEqual(h.calls.map(c=>c.length),[40,40,5],'85 pedidos distintos en lotes de 40, sin repetir ids');assert.deepEqual(out.failed,[]);assert.equal(h.sleeps.length,0);}
 {const h=mk((b,n)=>n===1?{failed:['o3']}:{failed:[]});const out=await loadDensities(h.ports,'2026-12-01',ids(10));
  assert.deepEqual(h.calls,[ids(10),['o3']],'el reintento es solo del pedido afectado');assert.deepEqual(h.sleeps,[3000]);assert.deepEqual(out.failed,[]);assert.deepEqual(out.retried,['o3']);}
 {const h=mk(b=>({failed:b.filter(x=>x==='o3')}));const out=await loadDensities(h.ports,'2026-12-01',ids(10));
  assert.equal(h.calls.length,2,'un solo reintento aunque el fallo persista');assert.deepEqual(out.failed,['o3']);}
 {const h=mk((b,n)=>n===1?{failed:b,retryAfterS:7}:{failed:[]});await loadDensities(h.ports,'2026-12-01',ids(3));assert.deepEqual(h.sleeps,[7000],'respeta Retry-After');}
 {const h=mk(b=>({failed:b,retryAfterS:600}));const out=await loadDensities(h.ports,'2026-12-01',ids(3));assert.equal(h.calls.length,1,'Retry-After excesivo: no se insiste');assert.deepEqual(out.failed,ids(3));}
 {const h=mk(()=>{throw new Error('red')});const out=await loadDensities(h.ports,'2026-12-01',ids(2));assert.equal(h.calls.length,2);assert.deepEqual(out.failed,ids(2),'un error de red es fallo temporal, no ausencia');}
 {let live=true;const h=mk(()=>{live=false;return {failed:[]};});const out=await loadDensities({...h.ports,current:()=>live},'2026-12-01',ids(2));assert.equal(out,null,'jornada cambiada: se descarta');}
 {const h=mk(()=>({failed:[]}),async()=>null);const out=await loadDensities(h.ports,'2026-12-01',ids(2));assert.deepEqual(out.failed,ids(2),'sin poder leer lo registrado también queda pendiente');}

 // --- Gancho con servidor simulado ---
 const actor='00000000-0000-4000-8000-000000000001';
 const line=(o,i)=>({id:'L'+o+i,product_name:'Pollo vivo',unit:'UND',supplier_name:'PROV '+o,bird_type:'POLLO',quantity:20,male_quantity:10,female_quantity:10,presale_quantity:null});
 const order=(o,day)=>({id:'o'+o,display_label:'PED-'+o,customer_name:'CLIENTE '+o,delivery_date:day,lines:[line(o,1)]});
 let invokes=[],rpcs=[],script=()=>({data:{recorded:[],failed:[]},error:null}),densities=()=>[9],hold=null;
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,{body})=>{invokes.push({name,day:body.delivery_date,ids:[...body.header_ids]});if(hold)await hold.promise;return script(body,invokes.length);}}});
 supabase.rpc=async(name,args)=>{rpcs.push({name,day:args.p_day,ids:[...args.p_orders]});return {data:args.p_orders.flatMap(o=>densities(o,args.p_day)===null?[]:[{orderId:o,lineId:'L'+o.slice(1)+'1',densities:densities(o,args.p_day)}]),error:null};};
 let api,orders=[],day='2026-12-01',loading=true;
 const Probe=()=>{api=usePurchaseDensities(day,true,orders,loading);return null;};
 root=createRoot(document.getElementById('root'));
 const paint=async()=>{await act(async()=>root.render(React.createElement(Probe)));await act(async()=>{await new Promise(r=>setTimeout(r,30));});};
 const reset=()=>{invokes=[];rpcs=[];script=()=>({data:{recorded:[],failed:[]},error:null});densities=()=>[9];hold=null;};
 const status=o=>api.status('o'+o,orders.find(x=>x.id==='o'+o).lines[0]);
 const wait=ms=>act(async()=>{await new Promise(r=>setTimeout(r,ms));});

 // 1) Carga completa: los pedidos llegan de uno en uno y no hay ninguna petición hasta que termina.
 await paint();
 for(let n=1;n<=12;n++){orders=[...orders,order(n,day)];await paint();}
 assert.equal(invokes.length,0,'mientras carga no se consulta');assert.equal(status(1),'pending');
 loading=false;await paint();
 assert.equal(invokes.length,1,'una sola solicitud al terminar la carga');assert.deepEqual([...invokes[0].ids].sort(),ids(12).sort());assert.equal(rpcs.length,1);
 assert.equal(status(5),'valid');assert.equal(api.line('o5',orders[4].lines[0]).purchase_densities[0],9);
 await paint();await paint();assert.equal(invokes.length,1,'sin repeticiones al volver a renderizar');
 // Un pedido tardío solo pide el nuevo.
 loading=true;orders=[...orders,order(13,day)];await paint();assert.equal(invokes.length,1);loading=false;await paint();
 assert.equal(invokes.length,2);assert.deepEqual(invokes[1].ids,['o13'],'solo el pedido nuevo');

 // 2) Recuperación ante 503: falla un pedido, se reintenta solo ese tras la espera.
 reset();orders=[];loading=true;day='2026-12-02';await paint();
 orders=ids(10).map((x,i)=>order(i+1,day));await paint();
 script=(body,n)=>({data:{recorded:[],failed:n===1?['o3']:[]},error:null});
 loading=false;await paint();
 assert.equal(invokes.length,1);assert.equal(status(3),'pending','mientras espera el reintento no es "sin densidad"');assert.equal(status(4),'valid');
 await wait(3300);
 assert.equal(invokes.length,2);assert.deepEqual(invokes[1].ids,['o3'],'reintento solo del afectado');assert.equal(status(3),'valid');

 // 3) Fallo persistente tras el reintento (incluye 409 del servidor, que nunca se aprueba): un solo reintento y la línea sigue bloqueada.
 reset();orders=[];loading=true;day='2026-12-01';await paint();
 orders=ids(6).map((x,i)=>order(i+1,day));await paint();
 script=(body)=>({data:{recorded:[],failed:body.header_ids.filter(x=>x==='o2')},error:null});
 loading=false;await paint();await wait(3300);
 assert.equal(invokes.length,2);assert.deepEqual(invokes[1].ids,['o2']);
 assert.equal(status(2),'failed','fallo temporal, no ausencia de densidad');assert.equal(api.failedCount,1,'la opción de reintento ve un pedido fallido');assert.equal(api.line('o2',orders[1].lines[0]).purchase_densities,undefined,'sigue bloqueada');
 assert.equal(status(1),'valid');
 await wait(3300);assert.equal(invokes.length,2,'no hay un tercer intento');
 script=()=>({data:{recorded:[],failed:[]},error:null});await act(async()=>api.retryFailed());await wait(50);
 assert.equal(invokes.length,3);assert.deepEqual(invokes[2].ids,['o2'],'reintento manual solo de los fallidos');assert.equal(status(2),'valid');assert.equal(api.failedCount,0);assert.equal(rpcs.at(-1).ids.length,1,'sin volver a leer los demás pedidos');

 // 4) Error HTTP con Retry-After (1 s) respetado.
 reset();orders=[];loading=true;day='2026-12-02';await paint();
 orders=ids(3).map((x,i)=>order(i+1,day));await paint();
 script=(body,n)=>n===1?{data:null,error:{context:{status:503,headers:new Headers({'Retry-After':'1'})}}}:{data:{recorded:[],failed:[]},error:null};
 const t0=Date.now();loading=false;await paint();await wait(1200);
 assert.equal(invokes.length,2);assert.ok(Date.now()-t0<2900,'esperó el Retry-After de 1 s, no los 3 s por defecto');assert.equal(status(1),'valid');

 // 5) Cambio de jornada durante la carga: la respuesta tardía de la jornada anterior no se aplica.
 reset();orders=[];loading=true;day='2026-12-01';await paint();
 orders=ids(4).map((x,i)=>order(i+1,day));await paint();
 let release;hold={promise:new Promise(r=>{release=r;})};densities=(o,d)=>d==='2026-12-01'?[9]:[7];
 loading=false;await paint();assert.equal(invokes.length,1);assert.equal(invokes[0].day,'2026-12-01');
 day='2026-12-02';orders=ids(4).map((x,i)=>order(i+1,day));loading=true;await paint();
 release();hold=null;await wait(60);
 assert.equal(rpcs.filter(r=>r.day==='2026-12-01').length,0,'no se lee lo de la jornada anterior');
 assert.equal(status(1),'pending','la jornada actual no recibió nada de la anterior');assert.equal(api.line('o1',orders[0].lines[0]).purchase_densities,undefined);
 loading=false;await paint();await wait(30);
 assert.equal(invokes.at(-1).day,'2026-12-02');assert.equal(status(1),'valid');assert.equal(api.line('o1',orders[0].lines[0]).purchase_densities[0],7,'densidades de la jornada actual');

 // 6) Las conversiones existentes no cambian: una línea que no necesita densidad no se consulta ni se modifica.
 reset();orders=[];loading=true;day='2026-12-01';await paint();
 orders=[{id:'o1',display_label:'P',customer_name:'C',delivery_date:day,lines:[{...line(1,1),unit:'JABA'},{...line(1,2),id:'L12',bird_type:'ROJA',product_name:'Gallina roja'}]}];await paint();
 loading=false;await paint();assert.equal(invokes.length,0);assert.equal(api.status('o1',orders[0].lines[0]),null);
 console.log('F2_PURCHASE_DENSITIES_PASS: una lectura al terminar la carga, reintento acotado con Retry-After, estados diferenciados, jornada cambiante sin contaminación');
}finally{if(root)await act(async()=>root.unmount());await server.close();}

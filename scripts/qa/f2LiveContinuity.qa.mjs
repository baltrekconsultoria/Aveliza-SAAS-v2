import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://tvwjtuotawpamkgtiote.supabase.co';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=fn=>{fn();return 1};globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act,useState}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true},appType:'custom'});
let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');
 client=supabase;
 const {SalesWorkspace}=await server.ssrLoadModule('/src/f2Live/SalesWorkspace.tsx');
 const actor='00000000-0000-4000-8000-000000000001',order='00000000-0000-4000-8000-000000000002',line='00000000-0000-4000-8000-000000000003';
 const session={access_token:'synthetic',user:{id:actor,role:'authenticated',is_anonymous:false}};
 let listener;supabase.auth.onAuthStateChange=fn=>{listener=fn;return {data:{subscription:{unsubscribe(){}}}}};supabase.auth.getSession=async()=>({data:{session},error:null});
 let calls=0,denied=false;const queries=[];supabase.rpc=async (name,args)=>{assert.equal(name,'p07_sales_orders_read');queries.push(args);calls++;if(denied)return {error:{code:'42501'},data:null};return {error:null,data:{baseline_ready:true,total:21,last_header_sync_at:null,last_detail_sync_at:null,orders:[{id:order,display_label:'PED-SINTETICO',customer_name:'Cliente sintético',sales_status:'Confirmado',lines:[{id:line,product_name:'Producto sintético',supplier_name:null,bird_type:null,unit:'aves',quantity:100,presale_quantity:null}]}]}}};
 const routeRows=[{id:'route-line-synthetic',routeId:'route-synthetic',order:'COMPRA-SINT',route:'RUTA-SINT',supplier:'PROV-SINT',product:'PRODUCTO-SINT',density:null,plate:null,tripId:null}];
 function Harness(){const [view,setView]=useState('sales');return React.createElement(React.Fragment,null,...['sales','assignment','sheet','dispatch','weighing'].map(v=>React.createElement('button',{key:v,onClick:()=>setView(v)},v)),React.createElement(SalesWorkspace,{actor,view,canPlan:true,onNavigate:setView,routeRows}));}
 root=createRoot(document.getElementById('root'));await act(async()=>{root.render(React.createElement(Harness));await new Promise(r=>setTimeout(r,0));});
 const click=async t=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===t);assert.ok(e,t);await act(async()=>e.click())};
 const set=async(el,value)=>{const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);await act(async()=>el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true})));};
 await set(document.querySelector('[aria-label="Buscar por pedido o cliente"]'),'  Cliente sintético  ');await click('Buscar');assert.equal(queries.at(-1).p_search,'Cliente sintético');assert.equal(queries.at(-1).p_offset,0);await click('Siguiente');assert.equal(queries.at(-1).p_search,'Cliente sintético');assert.equal(queries.at(-1).p_offset,20);await click('Actualizar pedidos');assert.equal(queries.at(-1).p_offset,20);await click('Limpiar búsqueda');assert.equal(queries.at(-1).p_search,null);assert.equal(queries.at(-1).p_offset,0);
 await click('PED-SINTETICO · Cliente sintético · Confirmado');await click('Continuar a asignación de jabas');
 assert.equal(document.querySelector('[aria-label="Cantidad de jabas"]').readOnly,true);assert.equal(document.querySelector('[aria-label="Teclado para cantidad de jabas"]'),null);
 let selects=document.querySelectorAll('select');await set(selects[0],line);await set(document.querySelector('input[maxlength]'),'TRAILER-TEST');await set(selects[1],'JA');await click('Ingresar cantidad');assert.ok(document.querySelector('[aria-label="Teclado para cantidad de jabas"]'));await click('3');await click('Confirmar cantidad');await click('Agregar a la evaluación');
 await click('Ajustar jabas');await click('4');await click('Confirmar ajuste');
 for(const view of ['sheet','dispatch','weighing']){await click(view);assert.match(document.body.textContent,/PED-SINTETICO/);if(view==='sheet')assert.ok([...document.querySelectorAll('td')].some(td=>td.textContent==='4'));else assert.match(document.body.textContent,/4 jabas/);assert.match(document.body.textContent,/TRAILER-TEST/);}
 assert.match(document.body.textContent,/PROV-SINT/);assert.match(document.body.textContent,/no se infiere relación/);
 assert.ok(document.querySelector('.warehouse-weighing-hmi'));assert.match(document.body.textContent,/Sin lectura de balanza disponible/);assert.match(document.body.textContent,/Sin información de tickets/);
 await click('Activar lecturas simuladas de balanza');assert.match(document.body.textContent,/LECTURAS SIMULADAS/);assert.match(document.body.textContent,/96.8/);assert.ok([...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Capturar').every(b=>b.matches(':disabled')));
 assert.ok(document.querySelector('#warehouse-t2-weighing-view .warehouse-weighing-hmi'));await click('Entrar en Modo Pesaje');assert.equal(document.querySelector('#warehouse-t2-weighing-view [data-weighing-focus]')?.getAttribute('data-weighing-focus'),'active');assert.match(document.body.textContent,/PED-SINTETICO/);const block=document.querySelector('[aria-label="Clientes de despacho · Secuencia de evaluación"] button');assert.ok(block);await act(async()=>block.click());assert.match(document.body.textContent,/Asignación en sesión: 4 jabas/);await click('Salir del Modo Pesaje');assert.equal(document.querySelector('[data-weighing-focus="active"]'),null);
 const createTicket=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Crear ticket');assert.ok(createTicket?.matches(':disabled'));assert.ok(document.querySelector('.hmi-equipment')?.matches(':disabled'));assert.ok(document.querySelector('.hmi-ticket-band')?.matches(':disabled'));assert.doesNotMatch(document.body.textContent,/Destino QA A|Cliente demostración Norte/);
 assert.equal(calls,5);denied=true;await act(async()=>{listener('USER_UPDATED',session);await new Promise(r=>setTimeout(r,0));});await click('sales');assert.match(document.body.textContent,/no tiene acceso/);assert.doesNotMatch(document.body.textContent,/PED-SINTETICO/);await act(async()=>listener('SIGNED_OUT',null));assert.doesNotMatch(document.body.textContent,/PED-SINTETICO/);
 console.log('F2_LIVE_CONTINUITY_PASS: synthetic authenticated read, explicit jabas input, session continuity, logout clears');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close();}

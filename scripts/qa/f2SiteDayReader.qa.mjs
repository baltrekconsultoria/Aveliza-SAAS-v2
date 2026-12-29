import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_F2_SITE_DAY_READ='true';process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;
 const {AutomaticVerifiedOrders}=await server.ssrLoadModule('/src/f2Live/AutomaticVerifiedOrders.tsx');
 const actor='actor',session={access_token:'t',user:{id:actor,role:'authenticated',is_anonymous:false}};let denied=0;const received=[],bodies=[];
 supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});supabase.auth.getSession=async()=>({data:{session},error:null});
 supabase.rpc=async()=>{throw Error('respaldo inesperado')};
 let list={source:'sharepoint_site_date_candidates',delivery_date:'2050-12-31',site_id:'5a000000-0000-4000-8000-000000000001',unknown_site_count:2,complete_orders:false,pages:6,excluded_dates:0,coverage:'unverified',candidates:[{header_id:'7',sales_status:'presale'}]};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(_,{body})=>{bodies.push(body);if(body.list)return {error:null,data:list};return {error:null,data:{source:'sharepoint_live',logistics_proof:'unavailable',consulted_at:'2050-12-30T00:00:00.000Z',complete:true,order:{id:body.header_id,display_label:'7',customer_name:'C',zone:'ATE',sales_status:'Preventa',delivery_date:'2050-12-31',delivery_date_status:'available',lines:[]}}};}}});
 const invalidation={current:0},render=async date=>{if(root)await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,{actor,active:true,date,invalidation,accessEpoch:0,onOrder:o=>received.push(o.id),onInvalidate:()=>denied++}));await new Promise(r=>setTimeout(r,80));});};
 await render('2050-12-31');
 assert.deepEqual(bodies[0],{delivery_date:'2050-12-31',list:'site-day'},'cualquier fecha se consulta por sede');assert.equal(bodies[1].scope,'site');assert.deepEqual(received,['7']);assert.equal(denied,0);
 assert.match(document.body.textContent,/2 pedido\(s\) sin sede determinable/);assert.match(document.body.textContent,/sin constancia logística/);assert.match(document.body.textContent,/disponibilidad acreditada/);
 list={...list,unknown_site_count:0,candidates:[]};await render('2050-12-31');assert.match(document.body.textContent,/jornada sin pedidos/);
 list={...list,coverage:'partial'};await render('2050-12-31');assert.match(document.body.textContent,/sin pedidos en lo consultado/);assert.match(document.body.textContent,/incompleto/);
 console.log('F2_SITE_DAY_READER_PASS');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close();}

import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {RouteSupplyDetails}=await server.ssrLoadModule('/src/f2Live/RouteSupplyDetails.tsx');
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),route=id(2),day='2026-12-01';let calls=0,denied=false;
 supabase.auth.getSession=async()=>({data:{session:{access_token:'synthetic',user:{id:actor,role:'authenticated',is_anonymous:false}}},error:null});
 supabase.rpc=(name,args)=>{calls++;assert.equal(name,'t1_ro_route_supply_v1');assert.deepEqual(args,{p_route_id:route,p_line_limit:50});return {abortSignal:async()=>denied?{status:403,error:{code:'42501'},data:null}:{status:200,error:null,data:{routeId:route,purchaseOrderId:id(3),routeDate:day,routeStatus:'scheduled',routeVersion:2,destinationId:'9f014d6e-6291-42af-881d-5c583944a275',lines:[{routeLineId:id(4),purchaseOrderItemId:id(5),assignedCrates:0,actualCrates:null}],linesHasMore:true}}}};
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(RouteSupplyDetails,{actor,day,routeId:route,code:'RUTA-QA'})));assert.equal(calls,0);
 const click=async()=>act(async()=>{document.querySelector('button').click();await new Promise(r=>setTimeout(r,5))});await click();assert.equal(calls,1);assert.match(document.body.textContent,/Bambúes/);assert.match(document.body.textContent,/programadas 0/);assert.match(document.body.textContent,/observadas en ruta no informado/);assert.match(document.body.textContent,/primeras 50/);
 denied=true;await click();assert.match(document.body.textContent,/No fue posible verificar/);assert.doesNotMatch(document.body.textContent,/programadas 0/);
 console.log('F2_ROUTE_SUPPLY_DETAILS_PASS: explicit read, destination, unknown, truncation and denial');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}

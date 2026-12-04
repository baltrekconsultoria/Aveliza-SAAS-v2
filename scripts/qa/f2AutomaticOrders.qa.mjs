import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;
 const {AutomaticVerifiedOrders}=await server.ssrLoadModule('/src/f2Live/AutomaticVerifiedOrders.tsx');
 const actor='actor',session={access_token:'old',user:{id:actor,role:'authenticated',is_anonymous:false}};let listener=()=>{},searches=0,running=0,peak=0,denied=0;const received=[];
 supabase.auth.onAuthStateChange=fn=>{listener=fn;return {data:{subscription:{unsubscribe(){}}}}};supabase.auth.getSession=async()=>({data:{session},error:null});
 const candidates=['1','2','3','4'].map(header_id=>({header_id,sales_status:header_id==='2'?'confirmed':'presale'}));const dateReply={source:'sharepoint_date_candidates',complete_orders:false,pages:1,excluded_dates:0,coverage:'unverified',candidates};const calls=[];
 supabase.rpc=async()=>{throw Error('respaldo inesperado')};
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(_,{body})=>{if(body.delivery_date){searches++;return {error:null,data:dateReply}}calls.push(body.header_id);running++;peak=Math.max(peak,running);await new Promise(r=>setTimeout(r,10));running--;if(body.header_id==='3')return {error:{context:{status:409}}};const id=body.header_id==='4'?'9':body.header_id;return {error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-02T00:00:00Z',complete:true,order:{id,display_label:null,customer_name:null,sales_status:null,lines:[]}}}}}});
 const invalidation={current:0};root=createRoot(document.getElementById('root'));
 await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,{actor,active:true,date:'2026-12-02',invalidation,onOrder:o=>received.push(o.id),onInvalidate:()=>denied++}));await new Promise(r=>setTimeout(r,2));});
 session.access_token='renewed';await act(async()=>{listener('TOKEN_REFRESHED',session);await new Promise(r=>setTimeout(r,70));});
 assert.equal(searches,1);assert.equal(calls[0],'2');assert.equal(peak,2);assert.deepEqual(received.sort(),['1','2']);assert.equal(denied,0);assert.match(document.body.textContent,/4\/4 · 2 completos · 2 no verificados · 0 errores/);
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));received.length=0;
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(_,{body})=>{if(body.delivery_date)return {error:null,data:dateReply};await new Promise(r=>setTimeout(r,body.header_id==='1'?2:15));if(body.header_id==='1')return {error:{context:{status:403}}};return {error:null,data:{source:'sharepoint_live',consulted_at:'2026-12-02T00:00:00Z',complete:true,order:{id:body.header_id,display_label:null,customer_name:null,sales_status:null,lines:[]}}}}}});
 await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,{actor,active:true,date:'2026-12-02',invalidation,accessEpoch:0,onOrder:o=>received.push(o.id),onInvalidate:()=>{denied++;invalidation.current++}}));});
 await act(async()=>{await new Promise(r=>setTimeout(r,50));});
 assert.equal(denied,1);assert.deepEqual(received,[]);assert.match(document.body.textContent,/No hay autorización/);
 console.log('F2_AUTOMATIC_ORDERS_PASS: bounded concurrency, verified identity, partial rejection and token renewal');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close();}

import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_ENABLE_P07_SELECTIVE_READ='true';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;const {AutomaticVerifiedOrders}=await server.ssrLoadModule('/src/f2Live/AutomaticVerifiedOrders.tsx');
 const actor='synthetic-actor',day='2026-12-01',session={access_token:'synthetic-token',user:{id:actor,role:'authenticated',is_anonymous:false}};let calls=[],received=[],denied=0,mode='ok',pending;
 supabase.auth.getSession=async()=>({data:{session},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 const page=(ids,cursor)=>({source:'authorized_order_ids',delivery_date:day,complete_orders:false,coverage:cursor?'partial':'unverified',pages:1,excluded_dates:0,next_cursor:cursor,candidates:ids.map(header_id=>({header_id,sales_status:'unknown'}))});
 const order=id=>({source:'sharepoint_live',complete:true,consulted_at:'2026-12-01T12:00:00Z',order:{id,display_label:null,customer_name:null,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:'line-'+id,product_name:null,unit:'JABAS',supplier_name:null,bird_type:null,quantity:null,presale_quantity:null,male_quantity:1,female_quantity:null}]}});
 Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(_,{body})=>{calls.push(body);if(mode==='delay')return await new Promise(resolve=>{pending=resolve});if(mode==='denied')return {data:null,error:{context:{status:403}}};if(body.header_id)return {data:order(body.header_id),error:null};return {data:body.cursor?page(['2'],null):page(['10'],'10'),error:null}}}});
 const invalidation={current:0},props={actor,active:true,date:day,invalidation,accessEpoch:0,onOrder:o=>received.push(o.id),onInvalidate:()=>denied++};
 root=createRoot(document.getElementById('root'));await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,props));await new Promise(r=>setTimeout(r,60))});
 assert.deepEqual(received,['10','2']);assert.deepEqual(calls[1],{delivery_date:day,cursor:'10'});assert.deepEqual(calls[2],{header_id:'10',delivery_date:day});assert.match(document.body.textContent,/Cobertura parcial/);
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));received=[];calls=[];mode='denied';await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,props));await new Promise(r=>setTimeout(r,20))});assert.equal(denied,1);assert.deepEqual(received,[]);
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));received=[];mode='delay';await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,props));await new Promise(r=>setTimeout(r,5))});assert.ok(pending);
 await act(async()=>{root.render(React.createElement(AutomaticVerifiedOrders,{...props,date:'2026-12-02'}));pending({data:page(['10'],null),error:null});await new Promise(r=>setTimeout(r,10))});assert.deepEqual(received,[],'late page after day change must not populate the session');
 console.log('F2_SELECTIVE_MOUNTED_PASS: paginated route, denied session and late day response; synthetic only');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close()}

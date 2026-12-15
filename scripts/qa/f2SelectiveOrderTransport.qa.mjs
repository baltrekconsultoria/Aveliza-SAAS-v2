import assert from 'node:assert/strict';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://synthetic.example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
globalThis.fetch=async()=>{throw Error('unexpected network')};
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {readSelectiveOrders}=await server.ssrLoadModule('/src/f2Live/selectiveOrderTransport.ts');
 const {createSelectiveOrderSupabasePort}=await server.ssrLoadModule('/src/f2Live/selectiveOrderSupabasePort.ts');
 const day='2026-11-05',actor='synthetic',signal=new AbortController().signal;let session={actor,token:'one'},calls=[];
 const page=(ids,next)=>({source:'authorized_order_ids',delivery_date:day,complete_orders:false,coverage:next?'partial':'unverified',pages:1,excluded_dates:0,next_cursor:next,candidates:ids.map(header_id=>({header_id,sales_status:'unknown'}))});
 const order=id=>({source:'sharepoint_live',complete:true,consulted_at:'2026-12-01T12:00:00Z',order:{id,display_label:null,customer_name:null,sales_status:'Confirmado',delivery_date:day,delivery_date_status:'available',lines:[{id:'line-'+id,product_name:null,unit:'JABAS',supplier_name:null,bird_type:null,quantity:null,presale_quantity:null,male_quantity:1,female_quantity:null}]}});
 const port={enabled:true,actor,session:async()=>session,invoke:async body=>{calls.push(body);if(body.header_id)return body.header_id==='2'?{status:409,data:null}:{status:200,data:order(body.header_id)};return {status:200,data:body.cursor?page(['2'],null):page(['10'],'10')}}};
 let result=await readSelectiveOrders({...port,enabled:false},day,signal,3);assert.deepEqual(result,{ok:false,reason:'disabled'});assert.equal(calls.length,0);
 result=await readSelectiveOrders(port,day,signal,3);assert.equal(result.ok,true);assert.deepEqual(result.orders.map(x=>x.id),['10']);assert.equal(result.rejected,1);assert.equal(result.coverage,'partial');assert.deepEqual(calls[1],{delivery_date:day,cursor:'10'});assert.deepEqual(calls[2],{header_id:'10',delivery_date:day});
 calls=[];result=await readSelectiveOrders(port,day,signal,1);assert.equal(result.coverage,'partial');assert.equal(result.listTruncated,true);assert.equal(result.orders.length,1);
 result=await readSelectiveOrders(port,day,signal,1,undefined,null,['2']);assert.deepEqual(result,{ok:false,reason:'error'});
 result=await readSelectiveOrders(port,day,signal,1,undefined,null,['1']);assert.deepEqual(result,{ok:false,reason:'denied'});
 result=await readSelectiveOrders(port,day,signal,1,undefined,null,['1','2']);assert.deepEqual(result,{ok:false,reason:'denied'});
 const fortyOne=Array.from({length:41},(_,i)=>String(100+i));let detailCalls=0;
 const bounded={...port,invoke:async body=>body.header_id?(detailCalls++,{status:200,data:order(body.header_id)}):{status:200,data:page(fortyOne,null)}};
 const progress=[];result=await readSelectiveOrders(bounded,day,signal,3,p=>progress.push(p));assert.equal(result.ok,true);assert.equal(result.coverage,'partial');assert.equal(result.orders.length,40);assert.equal(result.nextCursor,'139');assert.equal(result.hasMore,true);assert.equal(detailCalls,40);assert.deepEqual(progress[0],{candidates:41,batchTotal:40,checked:0,verified:0,rejected:0});assert.equal(progress.at(-1).checked,40);
 result=await readSelectiveOrders(bounded,day,signal,3,undefined,'139',['100']);assert.equal(result.ok,true);assert.deepEqual(result.orders.map(x=>x.id),['140']);assert.equal(result.hasMore,false);
 result=await readSelectiveOrders(bounded,day,signal,3,undefined,'139',['999']);assert.deepEqual(result,{ok:false,reason:'denied'});
 const shifted={...port,invoke:async body=>body.header_id?{status:200,data:order(body.header_id)}:{status:200,data:page([...fortyOne.slice(1,6),'1051',...fortyOne.slice(6)],null)}};
 result=await readSelectiveOrders(shifted,day,signal,3,undefined,'139',['101']);assert.equal(result.ok,true);assert.deepEqual(result.orders.map(x=>x.id),['140']);
 let count=0;const denied={...port,invoke:async body=>{count++;return count===1?{status:200,data:page(['10'],'10')}:{status:403,data:null}}};assert.deepEqual(await readSelectiveOrders(denied,day,signal,3),{ok:false,reason:'denied'});
 count=0;const changed={...port,invoke:async body=>{count++;if(count===1)session={actor:'other',token:'two'};return {status:200,data:page(['10'],'10')}}};session={actor,token:'one'};assert.deepEqual(await readSelectiveOrders(changed,day,signal,3),{ok:false,reason:'denied'});
 session={actor,token:'one'};const invalid={...port,invoke:async()=>({status:200,data:page(['10'],'not-last')})};assert.deepEqual(await readSelectiveOrders(invalid,day,signal,3),{ok:false,reason:'error'});
 const revokeDuringDetails={...port,invoke:async body=>body.header_id?(body.header_id==='10'?{status:200,data:order('10')}:{status:403,data:null}):{status:200,data:page(['10','2'],null)}};
 result=await readSelectiveOrders(revokeDuringDetails,day,signal,3);assert.deepEqual(result,{ok:false,reason:'denied'});assert.equal('orders' in result,false,'partial private data must not survive source denial');
 for(const failure of [{status:503,data:null},{status:200,data:{}},'throw']){
  const transient={...port,invoke:async body=>!body.header_id?{status:200,data:page(['10','2'],null)}:body.header_id==='10'?{status:200,data:order('10')}:failure==='throw'?Promise.reject(Error('timeout')):failure};
  result=await readSelectiveOrders(transient,day,signal,3);assert.equal(result.ok,true);assert.equal(result.interrupted,true);assert.equal(result.coverage,'partial');assert.equal(result.nextCursor,'10');assert.equal(result.hasMore,true);assert.deepEqual(result.orders.map(x=>x.id),['10']);
 }
 const wrongDay={...port,invoke:async()=>({status:200,data:{...page(['10'],null),delivery_date:'2026-11-06'}})};assert.deepEqual(await readSelectiveOrders(wrongDay,day,signal,3),{ok:false,reason:'error'});
 const abort=new AbortController();abort.abort();assert.deepEqual(await readSelectiveOrders(port,day,abort.signal,3),{ok:false,reason:'cancelled'});
 let invoked=0;const client={auth:{getSession:async()=>({data:{session:{user:{id:actor,role:'authenticated',is_anonymous:false},access_token:'synthetic'}},error:null})},functions:{invoke:async(name,options)=>{invoked++;assert.equal(name,'p07-verified-order-read');assert.equal(options.signal,signal);return {data:null,error:{context:{status:403}}}}}};
 const disabled=createSelectiveOrderSupabasePort(client,actor);assert.equal((await disabled.invoke({delivery_date:day},signal)).status,403);assert.equal(invoked,0);const bound=createSelectiveOrderSupabasePort(client,actor,true);assert.deepEqual(await bound.session(),{actor,token:'synthetic'});assert.equal((await bound.invoke({delivery_date:day},signal)).status,403);assert.equal(invoked,1);assert.equal(await createSelectiveOrderSupabasePort(client,'different',true).session(),null);
 console.log('F2_SELECTIVE_TRANSPORT_PASS: pagination, detail, denial, session change and cancellation; synthetic only');
}finally{await server.close()}

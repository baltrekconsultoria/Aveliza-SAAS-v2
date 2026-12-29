import assert from 'node:assert/strict';
import {createGraphPageAdapter,projectPage} from '../../supabase/functions/_shared/persist07SalesGraphPage.review.mjs';
import {createWorkerRpcAdapters} from '../../supabase/functions/_shared/persist07SalesWorkerRpc.review.mjs';
import {createSalesWorker} from '../../supabase/functions/_shared/persist07SalesWorker.review.mjs';
const H='TBR_CLIENTES',D='TBR_CLIENTES_DETALLE',scope='PRODUCTIVE';
const endpoints={[H]:'https://graph.microsoft.com/v1.0/sites/test/lists/h/items/delta',[D]:'https://graph.microsoft.com/v1.0/sites/test/lists/d/items/delta'};
const item={id:'1',eTag:'v1',fields:{Title:'synthetic',cantidad:0,cantidadhembra:null,cantidadmacho:'2'}};
const projected=projectPage([item],D,'DELTA');
assert.equal(projected.items[0].quantity,0);assert.equal(projected.items[0].female_quantity,null);assert.equal(projected.items[0].male_quantity,null);assert.equal(projected.issues.length,1);
assert.equal(projectPage([{id:'1',deleted:{}}],D,'DELTA').items[0].source_change,'deleted');
assert.equal(projectPage([item,{...item,eTag:'v2'}],D,'DELTA').items[0].source_revision,'v2');
const response=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers});
let calls=0;const graph=createGraphPageAdapter({scope,endpoints,getToken:async()=> 'fixture',sleep:async()=>{},fetchFn:async(url,opts)=>{
 assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
 calls++;if(calls===1)return response({},429,{'Retry-After':'0'});
 return response({value:[item],'@odata.deltaLink':url+'?delta=1'});
}});
const rows=new Map();let seq=0,lose=true,expired=false;
const rpc=async(name,args)=>{
 assert.equal(name,'p07_sales_worker_step');assert.equal(args.p_scope,scope);
 const {p_list:l,p_op:op,p_payload:p,p_fence:f}=args;const row=rows.get(l)??{};rows.set(l,row);
 if(op==='ACQUIRE'){row.fence=f;return {data:{fence:f}}}assert.equal(row.fence,f);
 if(op==='LOAD')return {data:row.pending??null};
 if(op==='RESUME')return {data:{scope,source_list:l,run_id:l,status:'RUNNING',run_kind:'BASELINE',cursor_version:0,cursor_state:'INITIAL',cursor_url:null}};
 if(op==='SAVE'){row.pending=structuredClone(p);return {data:{}}}
 if(op==='APPLY'){assert.equal(p.requestKey,row.pending.requestKey);const data={run_id:l,cursor_version:1,final_page:true,replayed:!!row.receipt};row.receipt=true;if(lose){lose=false;throw Error('LOST_ACK')}return {data}}
 if(op==='CLEAR'){assert.ok(row.receipt);row.pending=null;return {data:{}}}
 if(op==='GRAPH_EXPIRED'){expired=true;return {data:{}}}
 if(op==='RELEASE')return {data:{}};throw Error(op);
};
const adapters=createWorkerRpcAdapters({rpc,uuid:()=>String(++seq),scope});
const worker=createSalesWorker({scope,endpoints,...adapters,graph,productiveAuthorized:true});
await assert.rejects(worker(D),/LOST_ACK/);assert.equal(calls,2);
assert.equal((await worker(D)).replayed,true);assert.equal(calls,2);
const gone=createGraphPageAdapter({scope,endpoints,getToken:async()=> 'fixture',fetchFn:async()=>response({},410)});
await assert.rejects(createSalesWorker({scope,endpoints,...adapters,graph:gone,productiveAuthorized:true})(H),/GRAPH_410/);assert.ok(expired);
const cross=createGraphPageAdapter({scope,endpoints,getToken:async()=> 'fixture',fetchFn:async()=>response({value:[],'@odata.deltaLink':endpoints[D]})});
await assert.rejects(cross.readProjectedPage({scope,list:H,url:endpoints[H],run:{run_kind:'BASELINE'}}),/GRAPH_INVALID_CURSOR/);
console.log('PERSIST07_GRAPH_WORKER_INTEGRATION_PASS');

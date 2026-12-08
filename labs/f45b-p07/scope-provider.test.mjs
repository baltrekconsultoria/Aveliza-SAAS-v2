import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createScopeProvider,createGrantedIdsProvider} from './supabase/functions/warehouse-t2-sharepoint-qa-read/scope-provider.ts';
const arg={actor:'synthetic',authorization:'Bearer synthetic',module:'sales',day:'2026-12-01',headerId:'101'};
test('only a strict true RPC response authorizes a specific order',async()=>{
 let calls=0;const fake=async(url,options)=>{calls++;assert.equal(new URL(url).pathname,'/rest/v1/rpc/p07_verified_order_scope_v1');assert.deepEqual(JSON.parse(options.body),{p_delivery_date:'2026-12-01',p_header_id:'101'});return Response.json(true)};
 const check=createScopeProvider('https://example.invalid','public',fake);assert.equal(await check(arg),true);assert.equal(await check({...arg,headerId:null}),false);assert.equal(calls,1);
});
test('scoped candidates accept only unique valid IDs',async()=>{
 const input={authorization:'Bearer synthetic',day:'2026-12-01',cursor:null};
 const good=createGrantedIdsProvider('https://example.invalid','public',async()=>Response.json({ids:['101'],has_more:false,next_cursor:null}));
 assert.deepEqual(await good(input),{ids:['101'],has_more:false,next_cursor:null});
 for(const value of [{ids:['101','101'],has_more:false},{ids:['private'],has_more:false},{ids:['101'],has_more:'false'}]){
  await assert.rejects(createGrantedIdsProvider('https://example.invalid','public',async()=>Response.json(value))(input));
 }
});
test('paginates using a validated last-id cursor',async()=>{
 const ids=Array.from({length:100},(_,i)=>String(1000+i));let request;
 const good=createGrantedIdsProvider('https://example.invalid','public',async(_u,o)=>{request=JSON.parse(o.body);return Response.json({ids,has_more:true,next_cursor:'1099'})});
 assert.equal((await good({authorization:'Bearer synthetic',day:'2026-12-01',cursor:'1'})).next_cursor,'1099');
 assert.equal(request.p_after_header_id,'1');
});
test('unavailable or malformed scope response fails closed',async()=>{
 for(const response of [new Response('',{status:403}),Response.json({allowed:true}),new Response('invalid')]){
  assert.equal(await createScopeProvider('https://example.invalid','public',async()=>response)(arg),false);
 }
});
test('scope calls inherit cancellation',async()=>{
 const controller=new AbortController();controller.abort();
 const mocked=async(_u,o)=>{assert.equal(o.signal.aborted,true);throw new DOMException('aborted','AbortError')};
 await assert.rejects(createScopeProvider('https://example.invalid','public',mocked)({...arg,signal:controller.signal}));
 await assert.rejects(createGrantedIdsProvider('https://example.invalid','public',mocked)({authorization:arg.authorization,day:arg.day,cursor:null,signal:controller.signal}));
});

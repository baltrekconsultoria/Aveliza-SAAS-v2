import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createScopeProvider,createGrantedIdsProvider} from './supabase/functions/warehouse-t2-sharepoint-qa-read/scope-provider.ts';
const arg={actor:'synthetic',authorization:'Bearer synthetic',module:'sales',day:'2026-12-01',headerId:'101'};
test('only a strict true RPC response authorizes a specific order',async()=>{
 let calls=0;const fake=async(url,options)=>{calls++;assert.equal(new URL(url).pathname,'/rest/v1/rpc/p07_verified_order_scope_v1');assert.deepEqual(JSON.parse(options.body),{p_delivery_date:'2026-12-01',p_header_id:'101'});return Response.json(true)};
 const check=createScopeProvider('https://example.invalid','public',fake);assert.equal(await check(arg),true);assert.equal(await check({...arg,headerId:null}),false);assert.equal(calls,1);
});
test('scoped candidates accept only unique valid IDs',async()=>{
 const input={authorization:'Bearer synthetic',day:'2026-12-01'};
 const good=createGrantedIdsProvider('https://example.invalid','public',async()=>Response.json({ids:['101'],has_more:false}));
 assert.deepEqual(await good(input),{ids:['101'],has_more:false});
 for(const value of [{ids:['101','101'],has_more:false},{ids:['private'],has_more:false},{ids:['101'],has_more:'false'}]){
  await assert.rejects(createGrantedIdsProvider('https://example.invalid','public',async()=>Response.json(value))(input));
 }
});
test('unavailable or malformed scope response fails closed',async()=>{
 for(const response of [new Response('',{status:403}),Response.json({allowed:true}),new Response('invalid')]){
  assert.equal(await createScopeProvider('https://example.invalid','public',async()=>response)(arg),false);
 }
});

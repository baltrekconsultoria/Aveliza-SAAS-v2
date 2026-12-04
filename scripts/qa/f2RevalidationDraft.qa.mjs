import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {revalidateBeforeActionDraft:check}=await server.ssrLoadModule('/src/f2Live/revalidateBeforeActionDraft.ts');
 const proof={orderId:'synthetic-order',lineId:'synthetic-line',evidenceVersion:'synthetic-revision'};
 const actor='synthetic-actor',signal=new AbortController().signal;
 const session=async()=>({actor,generation:1});
 assert.equal((await check({session,proof:async()=>proof},proof,actor,signal)).ok,true);
 assert.equal((await check({session,proof:async()=>({...proof,evidenceVersion:'old'})},proof,actor,signal)).reason,'stale');
 assert.equal((await check({session,proof:async()=>null},proof,actor,signal)).reason,'stale');
 assert.equal((await check({session:async()=>null,proof:async()=>proof},proof,actor,signal)).reason,'authorization');
 assert.equal((await check({session,proof:async()=>{throw Error('network')}},proof,actor,signal)).reason,'unavailable');
 let calls=0;assert.equal((await check({session:async()=>({actor,generation:++calls}),proof:async()=>proof},proof,actor,signal)).reason,'authorization');
 let active=true;assert.equal((await check({session:async()=>active?{actor,generation:1}:null,proof:async()=>{active=false;return proof}},proof,actor,signal)).reason,'authorization');
 const controller=new AbortController();assert.equal((await check({session,proof:async()=>{controller.abort();return proof}},proof,actor,controller.signal)).reason,'cancelled');
 console.log('F2_REVALIDATION_DRAFT_PASS: per-action proof, authorization, races, invalidation and offline failure');
}finally{await server.close();}
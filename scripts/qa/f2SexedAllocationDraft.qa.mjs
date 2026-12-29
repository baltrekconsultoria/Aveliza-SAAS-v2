import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {checkSexedAllocationDraft:check,discardStaleOrderDraft:discard}=await server.ssrLoadModule('/src/f2Live/sexedAllocationDraft.ts');
 const base={authorized:true,evidenceValid:true,orderId:'synthetic-order',lineId:'synthetic-line',evidenceVersion:'synthetic-version',confirmedMale:8,confirmedFemale:5,allocations:[],male:3,female:2};
 assert.deepEqual(check(base),{ok:true,remainingMale:5,remainingFemale:3});
 const first={id:'trailer-a-plan',orderId:base.orderId,lineId:base.lineId,evidenceVersion:base.evidenceVersion,male:4,female:2};
 const second={...first,id:'trailer-b-plan',male:1,female:1};
 assert.deepEqual(check({...base,allocations:[first,second]}),{ok:true,remainingMale:0,remainingFemale:0});
 assert.equal(check({...base,allocations:[first,second],male:4}).reason,'limit');
 assert.equal(check({...base,allocations:[first,second],female:3}).reason,'limit');
 assert.equal(check({...base,authorized:false}).reason,'authorization');
 assert.equal(check({...base,evidenceValid:false}).reason,'evidence');
 assert.equal(check({...base,allocations:[{...first,evidenceVersion:'old'}]}).reason,'stale');
 assert.equal(check({...base,allocations:[first,first]}).reason,'invalid');
 assert.equal(check({...base,allocations:[first],replacementId:first.id,male:8,female:5}).ok,true);
 assert.equal(check({...base,allocations:[first],replacementId:'missing'}).reason,'invalid');
 assert.equal(check({...base,allocations:[first],replacementId:first.id,lineId:'different'}).reason,'invalid');
 for(const field of ['confirmedMale','confirmedFemale','male','female'])
  for(const value of [null,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])
   assert.equal(check({...base,[field]:value}).reason,'invalid',field);
 assert.equal(check({...base,male:0,female:0}).reason,'invalid');
 assert.equal(check({...base,allocations:[{...first,orderId:'other'}],male:8,female:5}).ok,true);
 const staleState={plans:[{id:'a',orderId:'o1'},{id:'b',orderId:'o1'},{id:'c',orderId:'o2'}],captures:[{assignmentId:'a'},{assignmentId:'c'}],selectedPlanId:'a'};
 assert.deepEqual(discard(staleState,'o1'),{plans:[{id:'c',orderId:'o2'}],captures:[{assignmentId:'c'}],selectedPlanId:null});
 assert.deepEqual(discard({...staleState,selectedPlanId:'c'},'o1').selectedPlanId,'c');
 assert.equal(staleState.plans.length,3);
 console.log('F2_SEXED_ALLOCATION_DRAFT_PASS: independent limits, cross-trailer accumulation, replacement, stale evidence and authorization');
}finally{await server.close();}
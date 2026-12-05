import assert from 'node:assert/strict';
import {classifyProgramError,sessionBoundOperationalServices,unavailableOperationalServices} from '../../src/f2Live/operationalContracts.ts';

const unavailable=unavailableOperationalServices();
for(const e of [{status:401},{status:403},{code:'42501'},{code:'PGRST301'}])assert.equal(classifyProgramError(e).kind,'unauthorized');
for(const e of [{status:409},{code:'40001'}])assert.equal(classifyProgramError(e).kind,'conflict');
assert.equal(classifyProgramError({status:503}).kind,'network');
assert.equal((await unavailable.purchases('2026-12-02')).error.kind,'unavailable');
let scope={actorId:'synthetic-admin',generation:1},lost=0,calls=0,answer;
const upstream={purchases:async()=>{calls++;return answer()},program:async()=>{calls++;return answer()},changeProgram:async()=>{calls++;return answer()}};
const service=sessionBoundOperationalServices(upstream,()=>scope,()=>lost++);
scope=null;assert.equal((await service.purchases('2026-12-02')).error.kind,'unauthorized');assert.equal(calls,0);
scope={actorId:'synthetic-admin',generation:1};answer=async()=>({ok:false,error:{kind:'unauthorized',message:'server denied'}});
assert.equal((await service.purchases('2026-12-02')).error.kind,'unauthorized');assert.equal(lost,1); // Administrator is not an authorization grant.
answer=async()=>({ok:false,error:{kind:'conflict',message:'stale revision'}});
assert.equal((await service.changeProgram({day:'2026-12-02',expectedRevision:'1'},{})).error.kind,'conflict');assert.equal(lost,1);
answer=async()=>{throw Error('transport')};assert.equal((await service.program('2026-12-02')).error.kind,'network');assert.equal(lost,1);
let resolve;answer=()=>new Promise(r=>{resolve=r});const pending=service.purchases('2026-12-02');
scope={actorId:'another-user',generation:2};resolve({ok:true,value:{items:[{private:'synthetic'}]}});
assert.equal((await pending).error.kind,'unauthorized');
scope={actorId:'synthetic-admin',generation:3};const revoked=service.program('2026-12-02');scope=null;resolve({ok:true,value:{payload:'synthetic'}});
assert.equal((await revoked).error.kind,'unauthorized');
scope={actorId:'synthetic-admin',generation:4};const refreshed=service.program('2026-12-02');scope={actorId:'synthetic-admin',generation:4};resolve({ok:true,value:{day:'2026-12-02',revision:'1'}});
assert.equal((await refreshed).ok,true); // Same identity and unchanged access generation survive refresh.
scope={actorId:'synthetic-admin',generation:5};const mutated=service.program('2026-12-02');scope.generation++;resolve({ok:true,value:{payload:'synthetic'}});
assert.equal((await mutated).error.kind,'unauthorized');
console.log('F2_LIVE_OPERATIONAL_BOUNDARY_PASS');

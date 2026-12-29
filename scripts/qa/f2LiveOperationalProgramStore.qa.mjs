import assert from 'node:assert/strict';
import {createOperationalProgramStore} from '../../src/f2Live/operationalProgramStore.ts';

let requests=[],writeCalls=0,changed=[];
const service={purchases:async()=>({ok:false,error:{kind:'unavailable',message:'not installed'}}),program:day=>new Promise(resolve=>requests.push({day,resolve})),changeProgram:async(context)=>{writeCalls++;changed.push(context);return {ok:false,error:{kind:'conflict',message:'stale'}}}};
const views=[],store=createOperationalProgramStore(service,v=>views.push(v));
const a=store.load('2026-12-01'),b=store.load('2026-12-02');
requests[0].resolve({ok:true,value:{day:'2026-12-01',revision:'old',previousRevision:null,payload:{}}});await a;
assert.equal(store.getState().status,'loading');assert.equal(store.getState().day,'2026-12-02');
requests[1].resolve({ok:true,value:{day:'2026-12-02',revision:'r1',previousRevision:null,payload:{}}});await b;
assert.equal(store.getState().status,'ready');await store.change({kind:'synthetic-test'});
assert.deepEqual(changed,[{day:'2026-12-02',expectedRevision:'r1'}]);assert.equal(store.getState().error.kind,'conflict');assert.equal('snapshot' in store.getState(),false);
await store.change({});assert.equal(writeCalls,1); // No implicit retry after conflict or absent write permission.
const c=store.load('2026-12-02');store.invalidate();requests[2].resolve({ok:true,value:{day:'2026-12-02',revision:'r2',previousRevision:null,payload:{}}});await c;assert.equal(store.getState().status,'idle');
const d=store.load('2026-12-03');requests[3].resolve({ok:false,error:{kind:'unauthorized',message:'denied'}});await d;assert.equal(store.getState().error.kind,'unauthorized');assert.equal('snapshot' in store.getState(),false);
const e=store.load('2026-12-03');requests[4].resolve({ok:true,value:{day:'2026-12-02',revision:'wrong-day',payload:{}}});await e;assert.equal(store.getState().error.kind,'unavailable');
const f=store.load('2026-12-03');requests[5].resolve({ok:true,value:null});await f;assert.equal(store.getState().error.kind,'unavailable');
// Recovery must accept only the requested day; a successful write must extend its revision.
let returned={day:'2026-12-01',revision:'r2',previousRevision:'r1',payload:{assignments:['synthetic']}};
const recoveryService={...service,program:async()=>({ok:true,value:{day:'2026-12-01',revision:'r1',previousRevision:null,payload:{}}}),changeProgram:async()=>({ok:true,value:returned})};
const recovered=createOperationalProgramStore(recoveryService,()=>{});await recovered.load('2026-12-01');await recovered.change({});
assert.equal(recovered.getState().snapshot.revision,'r2');
await recovered.load('2026-12-01');returned={...returned,previousRevision:'other'};await recovered.change({});
assert.equal(recovered.getState().error.kind,'conflict');assert.equal('snapshot' in recovered.getState(),false);
await recovered.load('2026-12-01');returned={...returned,revision:'r1',previousRevision:'r1'};await recovered.change({});
assert.equal(recovered.getState().error.kind,'conflict');assert.equal('snapshot' in recovered.getState(),false);
assert.ok(views.some(x=>x.status==='saving'));console.log('F2_LIVE_OPERATIONAL_PROGRAM_STORE_PASS');

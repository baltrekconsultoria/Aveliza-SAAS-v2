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
assert.ok(views.some(x=>x.status==='saving'));console.log('F2_LIVE_OPERATIONAL_PROGRAM_STORE_PASS');

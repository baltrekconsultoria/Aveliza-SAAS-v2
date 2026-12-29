import assert from 'node:assert/strict';
import {createP07OperationalBinding} from '../../src/features/warehouseT2/persist07OperationalBinding';
import {P07_PROJECT} from '../../src/features/warehouseT2/persist07RpcTransport';

const id=(n:number)=>'b0723000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),load=id(2),key=id(3),memory=new Map<string,string>();
const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>{memory.set(k,v)},removeItem:(k:string)=>{memory.delete(k)}};
let scope:string|undefined;
const binding=createP07OperationalBinding({enabled:true,projectUrl:P07_PROJECT,publishableKey:'sb_publishable_fixture',actor,context:{module:'DISPATCH',id:load},expectedScope:'PRODUCTIVE',session:async()=>({actor,token:'fixture.jwt.signature'}),storage,newId:()=>key,fetcher:async()=>new Response(JSON.stringify({ok:true,scope,operation:'SNAPSHOT',request_key:key,load_id:load,version:0,capacity_revision:'CAP',capacity:10,used:0,state:'PLANNING',can_assign:false,can_cancel:false,offers:[],assignments:[]}),{status:200})});
if(binding.module!=='DISPATCH')throw Error('unexpected module');
await binding.controller.refresh();assert.equal(binding.controller.getState().snapshot,null,'missing scope must fail closed');
scope='SYNTHETIC_QA';await binding.controller.refresh();assert.equal(binding.controller.getState().snapshot,null,'QA must not be interpreted as productive');
scope='PRODUCTIVE';await binding.controller.refresh();assert.equal(binding.controller.getState().snapshot?.load_id,load);
console.log('P07_AUTHENTICATED_SCOPE_PASS: missing and QA scope rejected, productive fixture accepted');

import assert from 'node:assert/strict';
import {createDispatchController,type Wire} from '../../src/qaPersistence/dispatchController';

const id=(n:number)=>'b0723000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),load=id(2),demand=id(3),bucket=id(4),storageMap=new Map<string,string>();
const storage={getItem:(key:string)=>storageMap.get(key)??null,setItem:(key:string,value:string)=>{storageMap.set(key,value)},removeItem:(key:string)=>{storageMap.delete(key)}};
let sequence=10,writes=0,reads=0,resolveWrite:((value:{status:number;body:unknown})=>void)|undefined,committed:Record<string,unknown>|null=null;
const response=(code:string,result:unknown)=>({status:200,body:{ok:true,code,result}});
const send=async(command:Wire)=>{
 if(command.operation==='SNAPSHOT')return response('SNAPSHOT',{ok:true,operation:'SNAPSHOT',request_key:command.request_key,load_id:load,version:2,capacity_revision:'rev-cap',capacity:10,used:0,state:'PLANNING',can_assign:true,can_cancel:false,offers:[{bucket_id:bucket,demand_id:demand,product_ref:'synthetic-product',order_ref:'synthetic-order',line_ref:'synthetic-line',source_revision:'rev-source',available:5,pending:5,bucket_version:3,demand_version:4}],assignments:[]});
 if(command.operation==='ASSIGN'){
  writes++;assert.equal(command.payload.expected_load_version,2);assert.equal(command.payload.capacity_revision,'rev-cap');
  const lines=command.payload.lines as Array<Record<string,unknown>>;assert.equal(lines[0].expected_demand_version,4);assert.equal(lines[0].expected_bucket_version,3);
  committed={ok:true,request_key:command.request_key,operation:'ASSIGN',assignment_id:command.payload.assignment_id,reservation_id:command.payload.reservation_id,replayed:false};
  return await new Promise<{status:number;body:unknown}>(resolve=>{resolveWrite=resolve});
 }
 if(command.operation==='READ'){reads++;return response('CONFIRMED',committed)}
 throw Error('unexpected operation');
};
const create=()=>createDispatchController({load,identity:actor,storage,send,newId:()=>id(sequence++)});
const first=create();await first.refresh();assert.equal(first.getState().snapshot?.version,2);
const pending=first.assign(demand,bucket,2);assert.equal(writes,1);assert.ok(first.getState().pending);assert.equal(storageMap.size,1);
const other=createDispatchController({load,identity:id(99),storage,send,newId:()=>id(sequence++)});assert.equal(other.getState().pending,null,'another identity cannot recover this journal');other.dispose();assert.equal(storageMap.size,1);
first.dispose();assert.equal(first.getState().snapshot,null);assert.equal(first.getState().pending,null);assert.equal(first.getState().blocked,true);
assert.ok(resolveWrite);resolveWrite(response('CONFIRMED',committed));await pending;
assert.equal(first.getState().receipt,null,'late acknowledgement cannot repopulate a disposed session');assert.equal(storageMap.size,1,'unknown outcome must remain recoverable');
await first.refresh();assert.equal(writes,1);
const restored=create();assert.ok(restored.getState().pending);await restored.recover();assert.equal(reads,1);assert.equal(writes,1,'recovery must not resend the write');assert.equal(storageMap.size,0);assert.equal(restored.getState().pending,null);assert.equal(restored.getState().receipt?.operation,'ASSIGN');
restored.dispose();assert.equal(restored.getState().receipt,null);
console.log('F2_DISPATCH_RECOVERY_LIFECYCLE_PASS: late ack isolated, journal preserved and receipt recovered without resend');

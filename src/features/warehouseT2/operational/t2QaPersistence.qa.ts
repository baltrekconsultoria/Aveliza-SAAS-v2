import assert from "node:assert/strict";
import {createQaPersistenceSession,prepareReservation,type QaEnvelope,type ReservationSnapshot} from "./t2QaPersistence";
const uuid=(n:number)=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0");
const b=uuid(1),b2=uuid(2),d=uuid(3),r=uuid(4);
let seq=100;
const snapshot:ReservationSnapshot={buckets:[{id:b,zone:"STOCK",product_ref:"QA-P",unit:"UND",physical_qty:10,reserved_qty:0,version:0},{id:b2,zone:"STOCK",product_ref:"QA-P",unit:"UND",physical_qty:10,reserved_qty:0,version:0}],demands:[{id:d,product_ref:"QA-P",unit:"UND",pending_qty:12,version:0}],reservations:[]};
const intent={kind:"RESERVE" as const,reservationId:r,lines:[{demandId:d,bucketId:b,quantity:6},{demandId:d,bucketId:b2,quantity:4}]};
const payload=prepareReservation(snapshot,intent,uuid(5));
assert.deepEqual(payload.payload.lines,[{demand_id:d,bucket_id:b,quantity:6,expected_demand_version:0,expected_bucket_version:0},{demand_id:d,bucket_id:b2,quantity:4,expected_demand_version:0,expected_bucket_version:0}]);
assert.throws(()=>prepareReservation(snapshot,{...intent,lines:[...intent.lines,{demandId:d,bucketId:b,quantity:1}]},uuid(5)),/DUPLICATE_LINE/);
assert.throws(()=>prepareReservation(snapshot,{...intent,lines:[{demandId:d,bucketId:b,quantity:11}]},uuid(5)),/INSUFFICIENT/);
assert.throws(()=>prepareReservation(snapshot,{...intent,lines:[{demandId:d,bucketId:b,quantity:0.5}]},uuid(5)),/INVALID_LINE/);
assert.throws(()=>prepareReservation({...snapshot,buckets:snapshot.buckets.map(x=>({...x,zone:"TEMPORAL"}))},intent,uuid(5)),/INVALID_LINE/);
assert.throws(()=>prepareReservation({...snapshot,demands:snapshot.demands.map(x=>({...x,unit:"JABAS"}))},intent,uuid(5)),/INVALID_LINE/);
assert.throws(()=>prepareReservation(snapshot,{kind:"UNDO",reservationId:r,reason:"test"},uuid(5)),/INVALID_UNDO/);
const server=structuredClone(snapshot);const receipts=new Map<string,string>();const sent:string[]=[];
let loseAck=true,failRead=false,malformed=false;
const port={async send(body:string){sent.push(body);const cmd=JSON.parse(body) as QaEnvelope;
 if(cmd.operation==="READ"){if(failRead)return {status:503,body:{}};return {status:200,body:{ok:true,code:"SYNTHETIC_READ_OK",request_id:uuid(++seq),snapshot:{...structuredClone(server),arrivals:[],returns:[],audit:[],...(malformed?{buckets:[{id:b,physical_qty:-1}]}:{})}}};}
 const prev=receipts.get(cmd.request_key);if(prev){assert.equal(prev,body);}else{
  receipts.set(cmd.request_key,body);
  if(cmd.operation==="RESERVE"){server.buckets[0].reserved_qty=6;server.buckets[1].reserved_qty=4;server.buckets.forEach(x=>x.version++);server.demands[0].pending_qty=2;server.demands[0].version++;server.reservations.push({id:r,status:"RESERVED",version:1});}
  else {server.buckets.forEach(x=>{x.reserved_qty=0;x.version++;});server.demands[0].pending_qty=12;server.demands[0].version++;server.reservations[0].status="RELEASED";server.reservations[0].version++;}
 }
 if(loseAck){loseAck=false;throw Error("synthetic lost response after commit");}
 return {status:200,body:{ok:true,code:"SYNTHETIC_COMMAND_OK",request_id:uuid(++seq)}};
}};
const session=createQaPersistenceSession(port,()=>uuid(++seq));
await assert.rejects(session.submit(intent),/NOT_READY/);
await session.refresh();assert.equal(session.state().phase,"ready");
const detached=session.state().snapshot!;detached.buckets[0].physical_qty=999;assert.equal(session.state().snapshot!.buckets[0].physical_qty,10);
await session.submit(intent);assert.equal(session.state().phase,"unconfirmed");assert.equal(session.state().snapshot,null);assert.equal(receipts.size,1);
const key=session.state().pendingKey,exact=sent.at(-1);
await assert.rejects(session.submit(intent),/NOT_READY/);await assert.rejects(session.refresh(),/UNCONFIRMED_PENDING/);
failRead=true;await session.retry();assert.equal(sent.at(-2),exact);assert.equal(receipts.size,1);assert.equal(session.state().phase,"confirmed_stale");assert.equal(session.state().lastConfirmedKey,key);assert.equal(session.state().pendingKey,null);
await assert.rejects(session.retry(),/NO_PENDING/);
failRead=false;await session.refresh();assert.equal(session.state().snapshot!.demands[0].pending_qty,2);
const fresh=createQaPersistenceSession(port,()=>uuid(++seq));await fresh.refresh();assert.equal(fresh.state().snapshot!.reservations[0].status,"RESERVED");
await fresh.submit({kind:"UNDO",reservationId:r,reason:"  QA undo  "});assert.equal(fresh.state().snapshot!.demands[0].pending_qty,12);assert.equal(receipts.size,2);
malformed=true;await fresh.refresh();assert.equal(fresh.state().snapshot,null);assert.equal(fresh.state().phase,"confirmed_stale");
const wrong=createQaPersistenceSession({send:async()=>({status:200,body:{ok:true,code:"SYNTHETIC_READ_OK",snapshot:{...snapshot,arrivals:[],returns:[],audit:[]}}})},()=>uuid(++seq));await wrong.refresh();assert.equal(wrong.state().phase,"unloaded");
console.log("PERSIST01_PASS: exact retry, no optimistic state, confirmed/stale distinction, fresh session read, undo, invalid projection and multi-line guards");

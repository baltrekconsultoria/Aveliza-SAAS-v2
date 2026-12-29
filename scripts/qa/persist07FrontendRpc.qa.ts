import assert from "node:assert/strict";
import {createP07RpcTransport,P07_PROJECT,type P07Session} from "../../src/features/warehouseT2/persist07RpcTransport";
import type {OperationsWire} from "../../src/qaPersistence/operationsController";
const id=(n:number)=>"b0721000-0000-4000-8000-"+String(n).padStart(12,"0");
const actor=id(1),context=id(2),key=id(3),business=id(4);
let session:P07Session|null={actor,token:"fixture.jwt.signature"},calls=0,raw:unknown=null,status=200,lastUrl="",lastBody:unknown;
const fetcher:typeof fetch=async(url,opts)=>{
 calls++;lastUrl=String(url);lastBody=JSON.parse(String(opts?.body));
 assert.equal(opts?.method,"POST");assert.equal(opts?.redirect,"error");assert.equal(opts?.credentials,"omit");
 const headers=new Headers(opts?.headers);assert.equal(headers.get("authorization"),"Bearer fixture.jwt.signature");assert.equal(headers.get("apikey"),"sb_publishable_fixture");
 return new Response(JSON.stringify(raw),{status});
};
const body=(r:{body:unknown})=>{assert.ok(r.body&&typeof r.body==="object"&&"code" in r.body);return r.body as {code:string;result?:unknown};};
const common={enabled:true,projectUrl:P07_PROJECT,publishableKey:"sb_publishable_fixture",actor,context,session:async()=>session,fetcher};
assert.throws(()=>createP07RpcTransport({...common,module:"RECEPTION",projectUrl:"https://wrong.invalid"}));
assert.throws(()=>createP07RpcTransport({...common,module:"RECEPTION",publishableKey:"sb_secret_fixture"}));
for(const module of ["RECEPTION","REPARTO"] as const){
 const field=module==="RECEPTION"?"lot_id":"route_id",name=module==="RECEPTION"?"reception":"reparto";
 const send=createP07RpcTransport({...common,module});
 const snapshot:OperationsWire={module,operation:"SNAPSHOT",request_key:key,payload:{[field]:context}};
 const base={ok:true,operation:"SNAPSHOT",request_key:key,[field]:context};
 raw=module==="RECEPTION"?{...base,purchase_order_id:id(5),purchase_order_item_id:id(6),source_revision:"R1",product_ref:"P1",lot_version:0,ticket_id:id(7),ticket_version:0,ticket_status:"OPEN",day_closed:false,container_id:id(8),bucket_id:id(9),bucket_version:0,physical:0,arrival_ref:"ARRIVAL",permissions:{correct:false,record:false,close:false,receive:false},products:["P1"],corrections:[],evidence:[],weighings:[]}
 :{...base,version:0,permissions:{arrive:false,deliver:false,return:false,handoff:false,relocate:false,accept:false},stops:[],lines:[],evidence:[],recipients:[],handoffs:[]};
 const result=await send(snapshot);
 assert.equal(result.status,200);assert.equal(body(result).code,"SNAPSHOT");
 assert.equal(lastUrl,P07_PROJECT+"/rest/v1/rpc/p07_review_"+name+"_read");
 assert.deepEqual(lastBody,{op:"SNAPSHOT",p:{[field]:context},k:key});
 const before=calls;
 assert.equal((await send({...snapshot,payload:{[field]:context,actor}})).status,400);
 assert.equal((await send({...snapshot,payload:{[field]:id(10)}})).status,400);
 assert.equal((await send({...snapshot,operation:module==="RECEPTION"?"DELIVER":"CORRECT"})).status,403);
 assert.equal(calls,before);
 raw={...base,request_key:id(10)};
 assert.equal((await send(snapshot)).status,503);
 const op=module==="RECEPTION"?"CORRECT":"DELIVER";
 const command:OperationsWire={module,operation:op,request_key:key,payload:{[field]:context}};
 raw={ok:true,request_key:key,operation:op,[field]:context,[module==="RECEPTION"?"business_id":"line_id"]:business,replayed:false,unexpected:"not exposed"};
 const receipt=await send(command);assert.equal(receipt.status,200);assert.equal(body(receipt).code,"CONFIRMED");
 assert.equal(lastUrl,P07_PROJECT+"/rest/v1/rpc/p07_review_"+name+"_write");assert.ok(!("unexpected" in (body(receipt).result as object)));
 raw=null;assert.equal(body(await send({...snapshot,operation:"READ",payload:{}})).code,"RECEIPT_UNKNOWN");
 status=403;assert.equal((await send(command)).status,403);status=200;
}
const disabled=createP07RpcTransport({...common,module:"DISPATCH",enabled:false});
const command={module:"DISPATCH" as const,operation:"SNAPSHOT" as const,request_key:key,payload:{load_id:context}};
const before=calls;assert.equal((await disabled(command)).status,404);
const active=createP07RpcTransport({...common,module:"DISPATCH"});
session=null;assert.equal((await active(command)).status,401);assert.equal(calls,before);
console.log("P07_FRONTEND_RPC_BOUNDARY_PASS: module routing, raw projections/receipts, session and context denial, missing receipt, no fallback");

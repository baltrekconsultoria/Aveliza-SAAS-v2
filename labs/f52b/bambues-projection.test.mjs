import test from "node:test";
import assert from "node:assert/strict";
import {projectBambuesSupply} from "./bambues-projection.mjs";
const m={bambues:"b",trapiche:"t",ica:"i"};
const line=(id,n)=>({routeLineId:id,purchaseOrderItemId:"p",assignedCrates:n});
const route=(id,dest,lines,more=false,status="scheduled")=>({routeId:id,purchaseOrderId:"order",routeStatus:status,destinationId:dest,lines,linesHasMore:more});
test("shared purchase item remains unique while route quantities retain destination",()=>{
 const result=projectBambuesSupply([route("r1","b",[line("l1",5)]),route("r2","i",[line("l2",8)]),route("r3",null,[line("l3",2)])],m);
 assert.equal(result.items.length,1);assert.equal(result.items[0].knownAssignedCrates,5);
 assert.equal(result.items[0].unknown,true);
 assert.deepEqual(result.items[0].routeLines.map(x=>x.decision),["bambues","excluded","unknown"]);
});
test("zero is known; null and truncated pages remain unknown; canceled route adds nothing",()=>{
 const result=projectBambuesSupply([route("r1","b",[line("l1",0),line("l2",null)],true),route("r2","b",[line("l3",10)],false,"cancelled")],m);
 assert.equal(result.returnedLinesComplete,false);assert.equal(result.items[0].knownAssignedCrates,0);
 assert.equal(result.items[0].unknown,true);assert.equal(result.items[0].routeLines[0].assignedCrates,0);
});
test("conflicting identifiers and malformed quantities are rejected",()=>{
 assert.throws(()=>projectBambuesSupply([route("r1","b",[line("l1",-1)])],m));
 assert.throws(()=>projectBambuesSupply([route("r1","b",[line("l1",1.5)])],m));
 assert.throws(()=>projectBambuesSupply([route("r1","b",[line("l1",5)]),route("r2","b",[line("l1",5)])],m));
 assert.throws(()=>projectBambuesSupply([route("r1","b",[line("l1",5)]),route("r1","b",[])],m));
});
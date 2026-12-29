import assert from "node:assert/strict";
import { MULTICRATE_QA as fixture } from "./warehouseT2MulticrateFixtures.qa";
import { add,edit,remove,recordsFor,diagnostics,total } from "./warehouseT2MulticrateQaModel";
import { DEMO_PURCHASES } from "./warehouseT2DemoSourcesFixtures.qa";
import { INITIAL_DISPATCH_BOARD_TRUCKS } from "./warehouseT2DispatchBoardModel";
const a="ingreso-qa-001",b="ingreso-qa-002";
const original=JSON.stringify(fixture), purchase=JSON.stringify(DEMO_PURCHASES), trucks=JSON.stringify(INITIAL_DISPATCH_BOARD_TRUCKS);
const blank={...fixture,records:[]};
const record={id:"one",ingresoId:a,type:"Tipo QA",original:null,edited:1,unit:"jabas"};
let s=add(blank,record);assert.equal(recordsFor(s,a).length,1);console.log("MJ-01 PASS");
s=add(s,{...record,id:"two",type:"Otro",edited:2});assert.equal(recordsFor(s,a).length,2);console.log("MJ-02 PASS");
assert.deepEqual(recordsFor(s,a).map(x=>x.edited),[1,2]);console.log("MJ-03 PASS");
const untouched=recordsFor(s,a)[1];s=edit(s,a,"one","Tipo QA",9);assert.deepEqual(recordsFor(s,a)[1],untouched);assert.equal(recordsFor(s,a)[0].original,null);console.log("MJ-04 PASS");
s=remove(s,a,"one");assert.equal(s.ingresos.length,2);assert.equal(recordsFor(s,a).length,1);console.log("MJ-05 PASS");
for(const bad of [-1,NaN,Infinity,-Infinity,1.5,Number.MAX_SAFE_INTEGER+1]){assert.equal(edit(s,a,"two","Otro",bad),s);assert.equal(add(s,{...record,id:"invalid",edited:bad}),s)}
s=edit(s,a,"two","Otro",0);assert.equal(recordsFor(s,a)[0].edited,0);s=edit(s,a,"two","Otro",null);assert.equal(recordsFor(s,a)[0].edited,null);console.log("MJ-06 PASS");
assert.equal(recordsFor(fixture,a).length,3);assert.equal(recordsFor(fixture,b)[0].edited,0);assert.equal(edit(fixture,b,"registro-a","B",7).records[0].edited,40);console.log("MJ-07 PASS");
assert.equal(JSON.stringify(fixture),original);assert.equal(JSON.stringify(DEMO_PURCHASES),purchase);assert.equal(total(fixture,a),75);console.log("MJ-08 PASS");
assert.equal(JSON.stringify(INITIAL_DISPATCH_BOARD_TRUCKS),trucks);assert(!fixture.ingresos.some(i=>INITIAL_DISPATCH_BOARD_TRUCKS.some(t=>t.id===i.id)));console.log("MJ-09 PASS");
assert(diagnostics(fixture,b).includes("Tipo de jaba ausente"));assert(diagnostics(fixture,b).includes("Cantidad ausente"));assert(diagnostics(fixture,b).includes("Tipo de jaba duplicado"));assert(diagnostics(fixture,"").length);assert.equal(add(s,{...record,ingresoId:"missing"}),s);assert.equal(total(fixture,b),null);
const badUnit={...fixture,records:[{...fixture.records[0],unit:"aves"}]};assert(diagnostics(badUnit,a).includes("Unidad incompatible"));assert.equal(total(badUnit,a),null);
const duplicate=add(s,{...record,id:"three",type:"Otro",edited:2});assert.equal(recordsFor(duplicate,a).length,2);assert(diagnostics(duplicate,a).includes("Tipo de jaba duplicado"));console.log("MJ-10 PASS");
const changed=edit(fixture,a,"registro-a","Tipo A",41);assert.equal(recordsFor(changed,b)[0].edited,0);assert.equal(recordsFor(changed,a)[0].edited,41);assert.equal(recordsFor(changed,a)[0].original,40);console.log("MJ-11 PASS");

// Referencia no acreditada: no se convierte en ingreso ni en vínculo de compra.
const untrustedReference={ purchaseId:"compra-no-acreditada-qa", ingresoId:"ingreso-no-acreditado-qa" };
assert.equal(add(fixture,{...record,id:"orphan",ingresoId:untrustedReference.ingresoId}),fixture);
assert.deepEqual(recordsFor(fixture,untrustedReference.ingresoId),[]);
assert(fixture.ingresos.every(x=>!("routeId" in x)&&!("plate" in x)&&!("purchaseOrderId" in x)));
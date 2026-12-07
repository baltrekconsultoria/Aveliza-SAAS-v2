import assert from "node:assert/strict";
import {validateOpening} from "./persist07OpeningManifest.mjs";
const id=n=>"b0722000-0000-4000-8000-"+String(n).padStart(12,"0");
const dimension={product_ref:"PRODUCT-1",variant_ref:null,size_ref:null,sex:null,condition_ref:null,unit:"JABAS"};
const manifest={version:1,scope:"PRODUCTIVE",batch_id:id(1),cutoff_at:"2026-11-25T23:30:00Z",
 approval:{functional_ref:"ACTA-1",warehouse_ref:"ACTA-2",ti_ref:"ACTA-3"},
 stock_reconciliation:{mode:"COUNTED",evidence_ref:"COUNT-1",unresolved_reservations:0},
 loads:[{id:id(2),fleet_unit_id:id(3),driver_profile_id:id(4),capacity_jabas:100,capacity_revision:"CAP-1",source_ref:"LOAD-1"}],
 lots:[{id:id(5),purchase_order_id:id(6),purchase_order_item_id:id(7),commercial_version:1,product_ref:"PRODUCT-1",source_revision:"REV-1"}],
 routes:[{id:id(8),load_id:id(2),driver_profile_id:id(4),source_ref:"ROUTE-1",source_revision:"REV-1"}],
 stock:[{id:id(9),location_id:"LOCATION-1",zone:"STOCK",lot_ref:"LOT-1",...dimension,physical_qty:80,reserved_qty:0,count_evidence_ref:"COUNT-1",source_revision:"REV-1"}],
 demands:[{id:id(10),external_order_id:"ORDER-1",external_line_id:"LINE-1",...dimension,pending_qty:60,source_ref:"DEMAND-1",source_revision:"REV-1"}],
 duties:[{profile_id:id(4),duty_code:"CHOFER",approval_ref:"ACTA-4",expires_at:null}],
 load_grants:[{profile_id:id(4),load_id:id(2),action_code:"transfer.record",approval_ref:"ACTA-4",expires_at:null}],
 grants:[{actor:id(4),module:"REPARTO",context_id:id(8),operation:"READ",approval_ref:"ACTA-4",expires_at:null},{actor:id(4),module:"REPARTO",context_id:id(8),operation:"ARRIVE",approval_ref:"ACTA-4",expires_at:null}]};
const pass=validateOpening(manifest);assert.equal(pass.ok,true);assert.equal(pass.status,"STRUCTURE_ONLY_NOT_AUTHORIZED");assert.equal(pass.counts.stock,1);assert.match(pass.sha256,/^[0-9a-f]{64}$/);
assert.equal(validateOpening(Object.fromEntries(Object.entries(manifest).reverse())).sha256,pass.sha256);
const reject=(edit,code)=>{const m=structuredClone(manifest);edit(m);const result=validateOpening(m);assert.equal(result.ok,false,code);assert.ok(result.errors.includes(code),JSON.stringify(result));};
reject(m=>m.scope="SYNTHETIC_QA","MANIFEST_HEADER");
reject(m=>m.approval.warehouse_ref="","APPROVAL_REFS_REQUIRED");
reject(m=>m.stock=[],"COUNTED_STOCK_MISSING");
reject(m=>m.stock_reconciliation.mode="CERTIFIED_EMPTY","EMPTY_DECLARATION_CONFLICT");
reject(m=>m.stock_reconciliation.unresolved_reservations=1,"STOCK_RECONCILIATION_REQUIRED");
reject(m=>m.stock[0].reserved_qty=2,"STOCK_ROW_INVALID_OR_RESERVED");
reject(m=>m.stock[0].physical_qty=-1,"STOCK_ROW_INVALID_OR_RESERVED");
reject(m=>m.stock[0].physical_qty=1.2,"STOCK_ROW_INVALID_OR_RESERVED");
reject(m=>m.stock[0].unit="KG","STOCK_ROW_INVALID_OR_RESERVED");
reject(m=>m.stock.push({...m.stock[0],id:id(11)}),"DUPLICATE_STOCK_IDENTITY");
reject(m=>m.demands.push({...m.demands[0],id:id(12)}),"DUPLICATE_DEMAND_LINE");
reject(m=>m.lots.push({...m.lots[0],id:id(13)}),"DUPLICATE_PURCHASE_LINE_REVISION");
reject(m=>m.routes[0].driver_profile_id=id(14),"ROUTE_LOAD_MISMATCH");
reject(m=>m.grants[1].actor=id(15),"ROUTE_DRIVER_DUTY_REQUIRED");
reject(m=>m.duties=[],"ROUTE_DRIVER_DUTY_REQUIRED");
reject(m=>m.grants[0].context_id=id(16),"GRANT_INVALID");
reject(m=>m.grants[0].operation="transfer.record","GRANT_INVALID");
reject(m=>m.load_grants[0].action_code="DELIVER","LOAD_GRANT_INVALID");
reject(m=>m.grants[0].expires_at=m.cutoff_at,"GRANT_INVALID");
reject(m=>m.grants.push(m.grants[0]),"DUPLICATE_GRANT");
reject(m=>m.stock[0].source_revision="FIXTURE","STOCK_ROW_INVALID_OR_RESERVED");
reject(m=>m.loads[0].id=m.stock[0].id,"CROSS_ENTITY_DUPLICATE_ID");
reject(m=>m.extra="unexpected","MANIFEST_SHAPE");
reject(m=>m.stock=[null],"ROW_SHAPE");
const empty=structuredClone(manifest);empty.stock=[];empty.stock_reconciliation.mode="CERTIFIED_EMPTY";assert.equal(validateOpening(empty).ok,true);
const milli=structuredClone(manifest);milli.stock[0].unit="KG_MILLI";milli.stock[0].physical_qty=12345;assert.equal(validateOpening(milli).ok,true);
assert.notEqual(validateOpening(milli).sha256,pass.sha256);
console.log("P07_OPENING_MANIFEST_PASS: strict productive scope, counted/explicit empty stock, no unresolved reservations, unit integrity, separate grants, canonical digest; no writes");

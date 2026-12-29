import assert from "node:assert/strict";
import {prepareReceiptCorrection,prepareWeighing,prepareTicketClose,prepareWeighingCorrection,type ReceptionReadModel,type CaptureIntent,type ReceiptCorrectionIntent} from "./t2ReceptionPersistence";
import type {T2WeighingIdentity} from "./t2DomainContract";
const u=(n:number)=>"30000000-0000-4000-8000-"+String(n).padStart(12,"0");
const s:ReceptionReadModel={scope:"SYNTHETIC_QA",domain:{
 lots:[{id:u(1),source:{system:"T1_PURCHASE",externalId:u(2),revisionRef:"purchase-r2"},supplierId:u(3),productId:u(4),vehiclePlate:"QA-01",intakeDate:"2026-11-25"}],
 routes:[{id:u(5),originId:u(6),destinationId:u(7),movementType:"RECEPTION",active:true}],
 movements:[{id:u(8),routeId:u(5),originId:u(6),destinationId:u(7),movementType:"RECEPTION",documentRef:"QA-DOC",evidenceMode:"NORMAL"}],
 tickets:[{id:u(9),movementId:u(8),documentRef:"QA-DOC",kind:"OTHER",status:"OPEN"}],lists:[],weighings:[]},
 sources:[{lotId:u(1),purchaseOrderId:u(2),purchaseOrderItemId:u(10),sourceRevision:"purchase-r2",productId:u(4),scope:"SYNTHETIC_QA"}],
 tickets:[{ticketId:u(9),version:3,dayClosed:false}],receipts:[{purchaseOrderId:u(2),purchaseOrderItemId:u(10),sourceRevision:"purchase-r2",version:2,unit:"JABAS",scope:"SYNTHETIC_QA"}]};
const i:CaptureIntent={requestKey:u(11),lotId:u(1),purchaseOrderId:u(2),purchaseOrderItemId:u(10),sourceRevision:"purchase-r2",ticketId:u(9),expectedTicketVersion:3,weighingId:u(12),captureId:u(13),evidenceRef:"qa-evidence-1",productId:u(4),containerId:u(14),netWeightKg:12.345,actualBirds:10,crates:1,capturedAt:"2026-11-25T14:00:00Z",weighingMode:"CRATED",sourceWeighingId:null};
const correction:ReceiptCorrectionIntent={requestKey:u(15),purchaseOrderId:u(2),purchaseOrderItemId:u(10),sourceRevision:"purchase-r2",expectedVersion:2,productId:u(4),dimension:"Macho",crates:0,density:null,reason:"QA correction"};
const before=structuredClone(s);
const p=prepareWeighing(s,i);assert.equal(p.status,"PENDING_SERVER_ATTESTATION");assert.equal(p.payload.net_weight_kg,12.345);assert.equal(p.payload.actual_birds,10);assert.equal(p.payload.crates,1);assert.ok(!("recorded_by" in p.payload));assert.ok(!JSON.stringify(p).includes("SERVER_IDENTITY_REQUIRED"));assert.deepEqual(prepareWeighing(s,i),p);
assert.equal(prepareReceiptCorrection(s,correction).payload.crates,0);assert.equal(prepareReceiptCorrection(s,correction).payload.density,null);
assert.throws(()=>prepareReceiptCorrection({...s,receipts:s.receipts.map(r=>({...r,unit:"UND"}))},correction),/INVALID_CORRECTION/);
assert.throws(()=>prepareReceiptCorrection(s,{...correction,expectedVersion:1}),/SOURCE_CHANGED/);
assert.throws(()=>prepareReceiptCorrection(s,{...correction,density:0}),/INVALID_CORRECTION/);
assert.throws(()=>prepareWeighing(s,{...i,purchaseOrderItemId:u(99)}),/LOT_SOURCE_CHANGED/);
assert.throws(()=>prepareWeighing(s,{...i,sourceRevision:"old"}),/LOT_SOURCE_CHANGED/);
assert.throws(()=>prepareWeighing(s,{...i,expectedTicketVersion:1}),/TICKET_CHANGED/);
assert.throws(()=>prepareWeighing(s,{...i,netWeightKg:NaN}),/INVALID_CAPTURE/);
assert.throws(()=>prepareWeighing(s,{...i,crates:0,weighingMode:"UNITS_NO_CRATE"}),/INVALID_CAPTURE/);
assert.throws(()=>prepareWeighing(s,{...i,sourceWeighingId:u(99)}),/INVALID_LINEAGE/);
assert.throws(()=>prepareWeighing({...s,tickets:[{...s.tickets[0],dayClosed:true}]},i),/TICKET_NOT_OPEN/);
assert.throws(()=>prepareTicketClose(s,i),/TICKET_CLOSE_BLOCKED/);
const w:T2WeighingIdentity={id:i.weighingId,lotId:i.lotId,ticketId:i.ticketId,lineage:"ROOT",sourceWeighingId:null,replacesWeighingId:null,captureId:i.captureId,evidenceRef:i.evidenceRef,originId:u(6),destinationId:u(7),productId:i.productId,netWeightKg:i.netWeightKg,actualBirds:i.actualBirds,crates:i.crates,containerId:i.containerId,capturedAt:i.capturedAt,recordedBy:u(16),weighingMode:"CRATED",status:"VALID",voidRecord:null};
const saved={...s,domain:{...s.domain,weighings:[w]}};
assert.throws(()=>prepareWeighing(saved,i),/CAPTURE_ALREADY_USED/);
assert.throws(()=>prepareWeighing(saved,{...i,weighingId:u(17),captureId:u(18)}),/CAPTURE_ALREADY_USED/);
assert.equal(prepareTicketClose(saved,i).operation,"PROPOSE_CLOSE_TICKET");
assert.throws(()=>prepareTicketClose({...saved,domain:{...saved.domain,weighings:[{...w,status:"VOIDED",voidRecord:{actorId:u(16),reason:"QA",at:i.capturedAt}}]}},i),/TICKET_CLOSE_BLOCKED/);
const preview=prepareWeighingCorrection({...saved,tickets:[{...s.tickets[0],dayClosed:true}]},{...i,kind:"VALUE",reason:"QA value"});
assert.equal(preview.payload.required_approval_preview,"HIGHER_AUTHORITY_CLOSED_DAY");assert.equal(preview.payload.execute_automatically,false);
assert.deepEqual(s,before);
console.log("PERSIST03_PASS: explicit source, correction overlay, unique evidence, native observations, ticket guards and correction preview; no writes");

/**
 * PERSIST-03: prospective synthetic reception and weighing command proposals.
 * No transport, actual capture, inventory mutation, actor assertion or T1 write.
 * All versions, source relations, evidence and permissions require server checks.
 */
import {validateT2DomainSnapshot,planT2Correction,type T2DomainSnapshot,type T2WeighingIdentity,type T2CorrectionKind} from "./t2DomainContract";
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const text=(x:unknown,max=240):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
const nat=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const positive=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=Number.MAX_SAFE_INTEGER;
const fail=(code:string):never=>{throw Error(code);};
type Source={lotId:string;purchaseOrderId:string;purchaseOrderItemId:string;sourceRevision:string;productId:string;scope:"SYNTHETIC_QA"};
type VersionedTicket={ticketId:string;version:number;dayClosed:boolean};
type VersionedReceipt={purchaseOrderId:string;purchaseOrderItemId:string;sourceRevision:string;version:number;unit:"UND"|"JABAS"|null;scope:"SYNTHETIC_QA"};
export type ReceptionReadModel={scope:"SYNTHETIC_QA";domain:T2DomainSnapshot;sources:readonly Source[];tickets:readonly VersionedTicket[];receipts:readonly VersionedReceipt[]};
type Base={requestKey:string};
type SourceIntent={lotId:string;purchaseOrderId:string;purchaseOrderItemId:string;sourceRevision:string};
export type CaptureIntent=Base&SourceIntent&{ticketId:string;expectedTicketVersion:number;weighingId:string;captureId:string;evidenceRef:string;productId:string;containerId:string;netWeightKg:number;actualBirds:number;crates:number;capturedAt:string;weighingMode:"CRATED"|"UNITS_NO_CRATE";sourceWeighingId:string|null};
export type ReceiptCorrectionIntent=Base&{purchaseOrderId:string;purchaseOrderItemId:string;sourceRevision:string;expectedVersion:number;productId:string;dimension:"Macho"|"Hembra"|"No aplica";crates:number|null;density:number|null;reason:string};
type TicketIntent=Base&{ticketId:string;expectedTicketVersion:number};
export type ReceptionProposal={status:"PENDING_SERVER_ATTESTATION";operation:"PROPOSE_RECEPTION_CORRECTION"|"PROPOSE_RECORD_WEIGHING"|"PROPOSE_CLOSE_TICKET"|"PROPOSE_WEIGHING_CORRECTION";request_key:string;payload:Record<string,unknown>};
const distinct=(xs:readonly string[])=>new Set(xs).size===xs.length;
function gate(s:ReceptionReadModel,key:string){
 if(s.scope!=="SYNTHETIC_QA"||!uuid(key))return fail("INVALID_SCOPE_OR_KEY");
 if(!distinct(s.sources.map(x=>x.lotId))||!distinct(s.tickets.map(x=>x.ticketId))||!distinct(s.receipts.map(x=>JSON.stringify([x.purchaseOrderId,x.purchaseOrderItemId]))))return fail("AMBIGUOUS_PROJECTION");
 if(validateT2DomainSnapshot(s.domain).length)return fail("INVALID_DOMAIN");
}
function ticket(s:ReceptionReadModel,i:TicketIntent){
 const v=s.tickets.find(x=>x.ticketId===i.ticketId),t=s.domain.tickets.find(x=>x.id===i.ticketId);
 if(!uuid(i.ticketId)||!t||!v||!nat(v.version)||v.version!==i.expectedTicketVersion||typeof v.dayClosed!=="boolean")return fail("TICKET_CHANGED");
 return {v,t};
}
const propose=(operation:ReceptionProposal["operation"],key:string,payload:Record<string,unknown>):ReceptionProposal=>({status:"PENDING_SERVER_ATTESTATION",operation,request_key:key,payload});
export function prepareReceiptCorrection(s:ReceptionReadModel,i:ReceiptCorrectionIntent):ReceptionProposal{
 gate(s,i.requestKey);
 const r=s.receipts.find(x=>x.purchaseOrderId===i.purchaseOrderId&&x.purchaseOrderItemId===i.purchaseOrderItemId);
 if(!r||r.scope!==s.scope||![i.purchaseOrderId,i.purchaseOrderItemId,i.productId].every(uuid)||!text(i.sourceRevision)||r.sourceRevision!==i.sourceRevision||!nat(r.version)||r.version!==i.expectedVersion)return fail("RECEIPT_SOURCE_CHANGED");
 if(!["Macho","Hembra","No aplica"].includes(i.dimension)||!text(i.reason,500)||(i.crates!==null&&(!nat(i.crates)||r.unit!=="JABAS"))||(i.density!==null&&!positive(i.density)))return fail("INVALID_CORRECTION");
 // Overlay to T2 reception only; no mutation of T1 order or native quantities.
 return propose("PROPOSE_RECEPTION_CORRECTION",i.requestKey,{scope:s.scope,purchase_order_id:i.purchaseOrderId,purchase_order_item_id:i.purchaseOrderItemId,source_revision:i.sourceRevision,expected_version:i.expectedVersion,product_id:i.productId,dimension:i.dimension,crates:i.crates,density:i.density,reason:i.reason.trim()});
}
export function prepareWeighing(s:ReceptionReadModel,i:CaptureIntent):ReceptionProposal{
 gate(s,i.requestKey);
 const {v,t}=ticket(s,i);
 if(t.status!=="OPEN"||v.dayClosed)return fail("TICKET_NOT_OPEN");
 const lot=s.domain.lots.find(x=>x.id===i.lotId),src=s.sources.find(x=>x.lotId===i.lotId);
 if(!lot||!src||src.scope!==s.scope||![i.lotId,i.purchaseOrderId,i.purchaseOrderItemId,i.productId,i.containerId,i.weighingId,i.captureId].every(uuid)||!text(i.sourceRevision)||src.purchaseOrderId!==i.purchaseOrderId||src.purchaseOrderItemId!==i.purchaseOrderItemId||src.sourceRevision!==i.sourceRevision||src.productId!==i.productId||lot.productId!==i.productId||lot.source.revisionRef!==i.sourceRevision||lot.source.system!=="T1_PURCHASE"||lot.source.externalId!==i.purchaseOrderId)return fail("LOT_SOURCE_CHANGED");
 const m=s.domain.movements.find(x=>x.id===t.movementId);
 if(!m||!text(i.evidenceRef)||!text(i.capturedAt)||!Number.isFinite(Date.parse(i.capturedAt))||!positive(i.netWeightKg)||!nat(i.actualBirds)||!nat(i.crates)||i.crates===0||i.weighingMode!=="CRATED")return fail("INVALID_CAPTURE");
 if(s.domain.weighings.some(x=>x.id===i.weighingId||x.captureId===i.captureId||x.evidenceRef===i.evidenceRef))return fail("CAPTURE_ALREADY_USED");
 const source=i.sourceWeighingId===null?null:s.domain.weighings.find(x=>x.id===i.sourceWeighingId);
 if(i.sourceWeighingId!==null&&(!uuid(i.sourceWeighingId)||!source||source.status!=="VALID"||source.lotId!==i.lotId||source.productId!==i.productId||source.destinationId!==m.originId))return fail("INVALID_LINEAGE");
 // Local prospective validation only. This sentinel is never sent or persisted.
 const candidate:T2WeighingIdentity={id:i.weighingId,lotId:i.lotId,ticketId:i.ticketId,lineage:source?"DERIVED":"ROOT",sourceWeighingId:i.sourceWeighingId,replacesWeighingId:null,captureId:i.captureId,evidenceRef:i.evidenceRef,originId:m.originId,destinationId:m.destinationId,productId:i.productId,netWeightKg:i.netWeightKg,actualBirds:i.actualBirds,crates:i.crates,containerId:i.containerId,capturedAt:i.capturedAt,recordedBy:"SERVER_IDENTITY_REQUIRED",weighingMode:i.weighingMode,status:"VALID",voidRecord:null};
 if(validateT2DomainSnapshot({...s.domain,weighings:[...s.domain.weighings,candidate]}).length)return fail("INVALID_CAPTURE_DOMAIN");
 return propose("PROPOSE_RECORD_WEIGHING",i.requestKey,{scope:s.scope,weighing_id:i.weighingId,capture_id:i.captureId,evidence_ref:i.evidenceRef,lot_id:i.lotId,purchase_order_id:i.purchaseOrderId,purchase_order_item_id:i.purchaseOrderItemId,source_revision:i.sourceRevision,ticket_id:i.ticketId,expected_ticket_version:i.expectedTicketVersion,source_weighing_id:i.sourceWeighingId,product_id:i.productId,container_id:i.containerId,net_weight_kg:i.netWeightKg,actual_birds:i.actualBirds,crates:i.crates,captured_at:i.capturedAt,weighing_mode:i.weighingMode});
}
export function prepareTicketClose(s:ReceptionReadModel,i:TicketIntent):ReceptionProposal{
 gate(s,i.requestKey);
 const {v,t}=ticket(s,i);
 if(t.status!=="OPEN"||v.dayClosed||!s.domain.weighings.some(w=>w.ticketId===t.id&&w.status==="VALID"))return fail("TICKET_CLOSE_BLOCKED");
 return propose("PROPOSE_CLOSE_TICKET",i.requestKey,{scope:s.scope,ticket_id:t.id,expected_ticket_version:i.expectedTicketVersion});
}
export function prepareWeighingCorrection(s:ReceptionReadModel,i:TicketIntent&{weighingId:string;kind:T2CorrectionKind;reason:string}):ReceptionProposal{
 gate(s,i.requestKey);
 const {v,t}=ticket(s,i),w=s.domain.weighings.find(x=>x.id===i.weighingId);
 if(!w||w.ticketId!==t.id||w.status!=="VALID"||!uuid(i.weighingId)||!text(i.reason,500)||!["VALUE","IDENTITY"].includes(i.kind))return fail("INVALID_WEIGHING_CORRECTION");
 const plan=planT2Correction(s.domain.weighings,w.id,i.kind,v.dayClosed);
 if(!plan.ok)return fail("INVALID_CORRECTION_LINEAGE");
 // The preview is not approval; backend recomputes impact and required authority.
 return propose("PROPOSE_WEIGHING_CORRECTION",i.requestKey,{scope:s.scope,ticket_id:t.id,expected_ticket_version:i.expectedTicketVersion,weighing_id:w.id,kind:i.kind,reason:i.reason.trim(),expected_affected_descendants:plan.affectedDescendantIds,required_approval_preview:plan.requiredApproval,execute_automatically:false});
}

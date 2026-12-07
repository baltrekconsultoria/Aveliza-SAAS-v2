// P07.2.2B: offline, non-mutating opening-manifest validation.
// This is a proposal contract, not evidence of approval or a database importer.
// Never commit a filled manifest. Only aggregate counts and digest leave this validator.
import {createHash} from "node:crypto";
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const str=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=240&&!/^(SYNTHETIC_QA|FIXTURE|QA-|DEMO-)/i.test(x);
const num=x=>Number.isSafeInteger(x)&&x>=0;
const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const obj=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const exact=(o,keys)=>obj(o)&&Object.keys(o).sort().join(",")===[...keys].sort().join(",");
const array=x=>Array.isArray(x)&&x.length<=10000;
// Match the hosted inventory CHECK constraints; KG_MILLI is integer thousandths of a kilogram.
const units=["JABAS","UND","KG_MILLI"];
const dimensions=["product_ref","variant_ref","size_ref","sex","condition_ref","unit"];
const identity=x=>JSON.stringify(dimensions.map(k=>x[k]));
const validIdentity=x=>str(x.product_ref)&&x.product_ref.length<=200&&["variant_ref","size_ref","sex","condition_ref"].every(k=>x[k]===null||str(x[k]))&&units.includes(x.unit);
const ops={DISPATCH:["READ","ASSIGN","CANCEL","REASSIGN"],RECEPTION:["READ","CORRECT","RECORD","CLOSE","RECEIVE"],REPARTO:["READ","ARRIVE","DELIVER","RETURN","RELOCATE","HANDOFF","ACCEPT"]};
const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
export function validateOpening(m){
 const errors=new Set(),bad=c=>errors.add(c),check=(yes,c)=>{if(!yes)bad(c);return yes};
 const fields=["version","scope","batch_id","cutoff_at","approval","stock_reconciliation","loads","lots","routes","stock","demands","duties","load_grants","grants"];
 if(!exact(m,fields))return {ok:false,errors:["MANIFEST_SHAPE"]};
 check(m.version===1&&m.scope==="PRODUCTIVE"&&uuid(m.batch_id)&&iso(m.cutoff_at),"MANIFEST_HEADER");
 check(exact(m.approval,["functional_ref","warehouse_ref","ti_ref"])&&Object.values(m.approval).every(str),"APPROVAL_REFS_REQUIRED");
 check(exact(m.stock_reconciliation,["mode","evidence_ref","unresolved_reservations"])&&["COUNTED","CERTIFIED_EMPTY"].includes(m.stock_reconciliation.mode)&&str(m.stock_reconciliation.evidence_ref)&&m.stock_reconciliation.unresolved_reservations===0,"STOCK_RECONCILIATION_REQUIRED");
 const arrays=["loads","lots","routes","stock","demands","duties","load_grants","grants"];
 if(!arrays.every(k=>array(m[k])))return {ok:false,errors:[...errors,"MANIFEST_ARRAYS"]};
 if(arrays.some(k=>m[k].some(x=>!obj(x))))return {ok:false,errors:[...errors,"ROW_SHAPE"]};
 const maps={};
 for(const k of ["loads","lots","routes","stock","demands"]){
  maps[k]=new Map();
  for(const x of m[k])if(check(uuid(x.id)&&!maps[k].has(x.id),"DUPLICATE_OR_INVALID_"+k.toUpperCase()+"_ID"))maps[k].set(x.id,x);
 }
 const unique=(rows,key,code)=>{const s=new Set();for(const x of rows){const k=key(x);if(s.has(k))bad(code);s.add(k);}};
 const seen=new Set();
 for(const map of Object.values(maps))for(const k of map.keys()){if(seen.has(k))bad("CROSS_ENTITY_DUPLICATE_ID");seen.add(k);}
 for(const l of m.loads)check(exact(l,["id","fleet_unit_id","driver_profile_id","capacity_jabas","capacity_revision","source_ref"])&&uuid(l.fleet_unit_id)&&uuid(l.driver_profile_id)&&num(l.capacity_jabas)&&l.capacity_jabas>0&&str(l.capacity_revision)&&str(l.source_ref),"LOAD_INVALID");
 for(const l of m.lots)check(exact(l,["id","purchase_order_id","purchase_order_item_id","commercial_version","product_ref","source_revision"])&&uuid(l.purchase_order_id)&&uuid(l.purchase_order_item_id)&&num(l.commercial_version)&&str(l.product_ref)&&l.product_ref.length<=200&&str(l.source_revision),"LOT_INVALID");
 unique(m.lots,x=>JSON.stringify([x.purchase_order_item_id,x.source_revision]),"DUPLICATE_PURCHASE_LINE_REVISION");
 for(const r of m.routes)check(exact(r,["id","load_id","driver_profile_id","source_ref","source_revision"])&&maps.loads.has(r.load_id)&&uuid(r.driver_profile_id)&&maps.loads.get(r.load_id)?.driver_profile_id===r.driver_profile_id&&str(r.source_ref)&&str(r.source_revision),"ROUTE_LOAD_MISMATCH");
 unique(m.routes,x=>JSON.stringify([x.source_ref,x.source_revision]),"DUPLICATE_ROUTE_SOURCE");
 for(const s of m.stock)check(exact(s,["id","location_id","zone","lot_ref",...dimensions,"physical_qty","reserved_qty","count_evidence_ref","source_revision"])&&str(s.location_id)&&s.location_id.length<=120&&["STOCK","TEMPORAL"].includes(s.zone)&&str(s.lot_ref)&&s.lot_ref.length<=200&&validIdentity(s)&&num(s.physical_qty)&&s.reserved_qty===0&&str(s.count_evidence_ref)&&str(s.source_revision),"STOCK_ROW_INVALID_OR_RESERVED");
 unique(m.stock,x=>JSON.stringify([x.location_id,x.zone,x.lot_ref,identity(x)]),"DUPLICATE_STOCK_IDENTITY");
 if(m.stock_reconciliation?.mode==="CERTIFIED_EMPTY")check(m.stock.length===0,"EMPTY_DECLARATION_CONFLICT");
 if(m.stock_reconciliation?.mode==="COUNTED")check(m.stock.length>0,"COUNTED_STOCK_MISSING");
 for(const d of m.demands)check(exact(d,["id","external_order_id","external_line_id",...dimensions,"pending_qty","source_ref","source_revision"])&&str(d.external_order_id)&&str(d.external_line_id)&&validIdentity(d)&&num(d.pending_qty)&&str(d.source_ref)&&str(d.source_revision),"DEMAND_INVALID");
 unique(m.demands,x=>JSON.stringify([x.external_order_id,x.external_line_id]),"DUPLICATE_DEMAND_LINE");
 const driverDuties=new Set();
 const validExpiry=x=>x===null||iso(x)&&Date.parse(x)>Date.parse(m.cutoff_at);
 for(const d of m.duties){
  if(check(exact(d,["profile_id","duty_code","approval_ref","expires_at"])&&uuid(d.profile_id)&&["AUXILIAR","CHOFER"].includes(d.duty_code)&&str(d.approval_ref)&&validExpiry(d.expires_at),"DUTY_INVALID")&&d.duty_code==="CHOFER")driverDuties.add(d.profile_id);
 }
 unique(m.duties,x=>JSON.stringify([x.profile_id,x.duty_code]),"DUPLICATE_DUTY");
 const loadActions=["transfer.record","empty.record","return.release","departure.approve","load.create_next"];
 for(const g of m.load_grants)check(exact(g,["profile_id","load_id","action_code","approval_ref","expires_at"])&&uuid(g.profile_id)&&maps.loads.has(g.load_id)&&loadActions.includes(g.action_code)&&str(g.approval_ref)&&validExpiry(g.expires_at),"LOAD_GRANT_INVALID");
 unique(m.load_grants,x=>JSON.stringify([x.profile_id,x.load_id,x.action_code]),"DUPLICATE_LOAD_GRANT");
 const targets={DISPATCH:maps.loads,RECEPTION:maps.lots,REPARTO:maps.routes};
 for(const g of m.grants){
  if(!check(exact(g,["actor","module","context_id","operation","approval_ref","expires_at"])&&uuid(g.actor)&&Object.hasOwn(ops,g.module)&&ops[g.module].includes(g.operation)&&targets[g.module].has(g.context_id)&&str(g.approval_ref)&&validExpiry(g.expires_at),"GRANT_INVALID"))continue;
  // The actual role/eligibility check is a separate live preflight, never inferred.
  if(g.module==="REPARTO"&&!["READ","ACCEPT"].includes(g.operation))check(targets.REPARTO.get(g.context_id).driver_profile_id===g.actor&&driverDuties.has(g.actor),"ROUTE_DRIVER_DUTY_REQUIRED");
 }
 unique(m.grants,x=>JSON.stringify([x.actor,x.module,x.context_id,x.operation]),"DUPLICATE_GRANT");
 if(errors.size)return {ok:false,errors:[...errors].sort()};
 return {ok:true,scope:"PRODUCTIVE",counts:Object.fromEntries(arrays.map(k=>[k,m[k].length])),sha256:createHash("sha256").update(JSON.stringify(canonical(m))).digest("hex"),status:"STRUCTURE_ONLY_NOT_AUTHORIZED"};
}

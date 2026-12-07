import {isId,isRecord} from "./dispatchContract.ts";
export type Module="RECEPTION"|"REPARTO";
export type Operation="CORRECT"|"RECORD"|"CLOSE"|"RECEIVE"|"ARRIVE"|"DELIVER"|"RETURN"|"HANDOFF"|"RELOCATE"|"ACCEPT";
export const operations={RECEPTION:["CORRECT","RECORD","CLOSE","RECEIVE"],REPARTO:["ARRIVE","DELIVER","RETURN","HANDOFF","RELOCATE","ACCEPT"]} as const;
const n=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const s=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=240;
const positive=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const list=(x:unknown):x is unknown[]=>Array.isArray(x)&&x.length<=1000;
const bools=(v:unknown,keys:string[])=>isRecord(v)&&keys.every(k=>typeof v[k]==="boolean");
export type Reception={lot_id:string;purchase_order_id:string;purchase_order_item_id:string;source_revision:string;product_ref:string;lot_version:number;ticket_id:string;ticket_version:number;ticket_status:"OPEN"|"CLOSED";day_closed:boolean;container_id:string;bucket_id:string;bucket_version:number;physical:number;arrival_ref:string;permissions:{correct:boolean;record:boolean;close:boolean;receive:boolean};products:string[];corrections:{id:string;product_ref:string;dimension:string;crates:number|null;density:number|null}[];evidence:string[];weighings:{id:string;net_weight_kg:number;actual_birds:number;crates:number;received:boolean}[]};
export type Route={route_id:string;version:number;permissions:{arrive:boolean;deliver:boolean;return:boolean;handoff:boolean;relocate:boolean;accept:boolean};stops:{id:string;order_ref:string;customer_ref:string;planned_sequence:number;actual_sequence:number|null}[];evidence:{id:string;purpose:"DELIVERY"|"RETURN"}[];lines:{id:string;stop_id:string;version:number;product_ref:string;loaded:number;available:number;delivery_key:string|null;delivered:number;returned:number}[];recipients:{id:string;line_id:string;stop_id:string;order_ref:string;customer_ref:string;pending:number;version:number;source_revision:string}[];handoffs:{id:string;line_id:string;quantity:number;accepted:boolean;destination:{bucket_id:string;location_ref:string;version:number;physical:number}|null}[]};
export type Snapshot=Reception|Route;
const pick=(x:Record<string,unknown>,keys:string[])=>Object.fromEntries(keys.map(k=>[k,x[k]]));
const unique=(xs:unknown[],key:(v:unknown)=>unknown)=>new Set(xs.map(key)).size===xs.length;
export function parseOperationsSnapshot(raw:unknown,module:Module,context:string,key:string):Snapshot|null{
 if(!isRecord(raw)||raw.ok!==true||raw.operation!=="SNAPSHOT"||raw.request_key!==key||!isId(context))return null;
 if(module==="RECEPTION"){
  const ids=["lot_id","purchase_order_id","purchase_order_item_id","ticket_id","container_id","bucket_id"],nums=["lot_version","ticket_version","bucket_version","physical"],texts=["source_revision","product_ref","arrival_ref"],permissions=["correct","record","close","receive"];
  if(raw.lot_id!==context||!ids.every(k=>isId(raw[k]))||!nums.every(k=>n(raw[k]))||!texts.every(k=>s(raw[k]))||!(raw.ticket_status==="OPEN"||raw.ticket_status==="CLOSED")||typeof raw.day_closed!=="boolean"||!bools(raw.permissions,permissions)||!list(raw.products)||!raw.products.every(s)||!list(raw.evidence)||!raw.evidence.every(isId)||!list(raw.corrections)||!list(raw.weighings))return null;
  const corrections=raw.corrections.map(x=>isRecord(x)&&isId(x.id)&&s(x.product_ref)&&["Macho","Hembra","No aplica"].includes(String(x.dimension))&&(x.crates===null||n(x.crates))&&(x.density===null||positive(x.density))?pick(x,["id","product_ref","dimension","crates","density"]):null);
  const weighings=raw.weighings.map(x=>isRecord(x)&&isId(x.id)&&positive(x.net_weight_kg)&&n(x.actual_birds)&&n(x.crates)&&x.crates>0&&typeof x.received==="boolean"?pick(x,["id","net_weight_kg","actual_birds","crates","received"]):null);
  if(corrections.some(x=>!x)||weighings.some(x=>!x)||!unique(raw.weighings,x=>(x as {id:string}).id)||!unique(raw.evidence,x=>x))return null;
  return {...pick(raw,[...ids,...nums,...texts,"ticket_status","day_closed"]),permissions:pick(raw.permissions as Record<string,unknown>,permissions),products:[...raw.products],evidence:[...raw.evidence],corrections,weighings} as Reception;
 }
 const permissions=["arrive","deliver","return","handoff","relocate","accept"];
 if(raw.route_id!==context||!n(raw.version)||!bools(raw.permissions,permissions)||!list(raw.stops)||!list(raw.evidence)||!list(raw.lines)||!list(raw.recipients)||!list(raw.handoffs))return null;
 const stops=raw.stops.map(x=>isRecord(x)&&isId(x.id)&&s(x.order_ref)&&s(x.customer_ref)&&n(x.planned_sequence)&&x.planned_sequence>0&&(x.actual_sequence===null||n(x.actual_sequence)&&x.actual_sequence>0)?pick(x,["id","order_ref","customer_ref","planned_sequence","actual_sequence"]):null);
 const evidence=raw.evidence.map(x=>isRecord(x)&&isId(x.id)&&(x.purpose==="DELIVERY"||x.purpose==="RETURN")?pick(x,["id","purpose"]):null);
 const lines=raw.lines.map(x=>isRecord(x)&&isId(x.id)&&isId(x.stop_id)&&stops.some(y=>y?.id===x.stop_id)&&s(x.product_ref)&&n(x.version)&&n(x.loaded)&&x.loaded>0&&n(x.available)&&x.available<=x.loaded&&n(x.delivered)&&x.delivered<=x.loaded&&n(x.returned)&&x.returned<=x.delivered&&(x.delivery_key===null||isId(x.delivery_key))?pick(x,["id","stop_id","version","product_ref","loaded","available","delivery_key","delivered","returned"]):null);
 if([...stops,...evidence,...lines].some(x=>!x)||![raw.stops,raw.evidence,raw.lines].every(xs=>unique(xs,x=>(x as {id:string}).id)))return null;
 const perms=raw.permissions as Record<string,unknown>;
 const recipients=raw.recipients.map(x=>isRecord(x)&&isId(x.id)&&isId(x.line_id)&&lines.some(l=>l?.id===x.line_id)&&isId(x.stop_id)&&stops.some(z=>z?.id===x.stop_id&&z.actual_sequence!==null&&z.order_ref===x.order_ref&&z.customer_ref===x.customer_ref)&&s(x.order_ref)&&s(x.customer_ref)&&n(x.pending)&&x.pending>0&&n(x.version)&&s(x.source_revision)?pick(x,["id","line_id","stop_id","order_ref","customer_ref","pending","version","source_revision"]):null);
 const handoffs=raw.handoffs.map(x=>{
  if(!isRecord(x)||!isId(x.id)||!isId(x.line_id)||!lines.some(l=>l?.id===x.line_id)||!n(x.quantity)||!x.quantity||typeof x.accepted!=="boolean")return null;
  const dest=x.destination;
  if(dest!==null&&(!perms.accept||x.accepted||!isRecord(dest)||!isId(dest.bucket_id)||!s(dest.location_ref)||!n(dest.version)||!n(dest.physical)))return null;
  return {...pick(x,["id","line_id","quantity","accepted"]),destination:dest===null?null:pick(dest as Record<string,unknown>,["bucket_id","location_ref","version","physical"])};
 });
 if((!perms.relocate&&recipients.length)||recipients.some(x=>!x)||handoffs.some(x=>!x)||!unique(recipients,x=>JSON.stringify([(x as Record<string,unknown>).line_id,(x as Record<string,unknown>).id]))||!unique(handoffs,x=>(x as Record<string,unknown>).id))return null;
 return {route_id:context,version:raw.version,permissions:pick(perms,permissions),stops,evidence,lines,recipients,handoffs} as Route;
}
export type Pending={key:string;operation:Operation;business:string|null};
export function parseOperationReceipt(raw:unknown,module:Module,context:string,p:Pending){
 if(!isRecord(raw)||raw.ok!==true||raw.request_key!==p.key||raw.operation!==p.operation||typeof raw.replayed!=="boolean")return false;
 return module==="RECEPTION"?raw.lot_id===context&&raw.business_id===p.business:raw.route_id===context&&raw.line_id===p.business;
}

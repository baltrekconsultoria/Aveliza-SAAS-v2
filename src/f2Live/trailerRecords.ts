import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import type {CrateMix} from './LoadAdjustments';

/**
 * Registro por tráiler en la sesión de evaluación: solo se agrega. No modifica T1: lo programado y lo que registró el
 * chofer se leen de la ruta; la recepción en local, las jabas, la guía y el cierre se guardan aquí.
 */
export type ReceivedLine={product:string;crates:number};
export type Guide={number:string;grossKg:number|null;netKg:number|null};
export type ClosedLine={product:string;programmed:number|null;declared:number;received:number|null;mix:CrateMix[];density:number|null;priceCategory:number|null};
type Base={routeId:string;route:string;at:string;by?:string};
export type TrailerEvent=Base&(
 {type:'received';lines:ReceivedLine[];reason:string}
 |{type:'mix';product:string;mix:CrateMix[]}
 |({type:'guide'}&Guide)
 |{type:'close';supplier:string;plate:string;driver:string;lines:ClosedLine[];guide:Guide});
export type CloseEvent=Extract<TrailerEvent,{type:'close'}>;

const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=200):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const free=(v:unknown,max=200):v is string=>typeof v==='string'&&v.length<=max;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=999999;
const kg=(v:unknown)=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<10000000;
const optional=(v:unknown)=>v===null||typeof v==='number'&&Number.isFinite(v);
const isMix=(v:unknown):v is CrateMix[]=>Array.isArray(v)&&v.length<=20&&v.every(c=>object(c)&&text(c.type,20)&&(c.crates===null||uint(c.crates)));
const isGuide=(v:unknown)=>object(v)&&free(v.number,40)&&kg(v.grossKg)&&kg(v.netKg);
const list=(v:unknown,each:(line:Record<string,unknown>)=>boolean)=>Array.isArray(v)&&v.length>0&&v.length<=20&&v.every(l=>object(l)&&text(l.product)&&each(l));

/** null cuando lo guardado no se puede interpretar: no se restaura a medias. */
export function parseTrailerEvents(raw:unknown):TrailerEvent[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>2000)return null;
 const valid=raw.every(x=>object(x)&&text(x.routeId,64)&&text(x.route)&&text(x.at,40)&&(x.by===undefined||text(x.by,64))&&(
  x.type==='received'?free(x.reason)&&list(x.lines,l=>uint(l.crates))
  :x.type==='mix'?text(x.product)&&isMix(x.mix)
  :x.type==='guide'?isGuide(x)
  :x.type==='close'&&free(x.supplier)&&free(x.plate)&&free(x.driver)&&isGuide(x.guide)&&list(x.lines,l=>optional(l.programmed)&&uint(l.declared)&&(l.received===null||uint(l.received))&&isMix(l.mix)&&optional(l.density)&&optional(l.priceCategory))));
 return valid?raw as TrailerEvent[]:null;
}

export type TrailerState={received:ReceivedLine[]|null;mix:Map<string,CrateMix[]>;guide:Guide|null;closed:CloseEvent|null;history:TrailerEvent[]};
export function trailerState(events:readonly TrailerEvent[],routeId:string):TrailerState{
 const state:TrailerState={received:null,mix:new Map(),guide:null,closed:null,history:[]};
 for(const event of events){
  if(event.routeId!==routeId||state.closed)continue;
  state.history.push(event);
  if(event.type==='received')state.received=event.lines;
  else if(event.type==='mix')state.mix.set(event.product,event.mix);
  else if(event.type==='guide')state.guide={number:event.number,grossKg:event.grossKg,netKg:event.netKg};
  else state.closed=event;
 }
 return state;
}

export type TrailerLine={product:string;programmed:number|null;declared:number;received:number|null;mix:CrateMix[];density:number|null;priceCategory:number|null};
const sum=(values:readonly (number|null|undefined)[])=>values.reduce<number>((n,v)=>n+(v??0),0);
/** Por producto (que distingue el sexo). Declarado es lo registrado por el chofer en T1; sin registro es cero. */
export function trailerLines(rows:readonly PurchaseRow[],state:TrailerState,earlierMix:ReadonlyMap<string,CrateMix[]>=new Map()):TrailerLine[]{
 if(state.closed)return state.closed.lines;
 const products=[...new Set([...rows.map(r=>r.product),...(state.received??[]).map(l=>l.product)])];
 return products.map(product=>{const own=rows.filter(r=>r.product===product),got=state.received?.filter(l=>l.product===product);
  return {product,programmed:own.length?sum(own.map(r=>r.crates)):null,declared:sum(own.map(r=>r.storedActualCrates)),
   received:state.received?sum(got?.map(l=>l.crates)??[]):null,mix:state.mix.get(product)??earlierMix.get(product)??[],
   density:own[0]?.density??null,priceCategory:own[0]?.priceCategory??null};});
}
export const difference=(line:{declared:number;received:number|null})=>line.received===null?null:line.received-line.declared;
export const signedCount=(value:number|null)=>value===null?'—':value===0?'0':(value>0?'+':'−')+Math.abs(value);

/** Abastecimiento para el resto de pantallas: lo recibido en local reemplaza a lo programado cuando ya se registró. */
export function applyReceived(rows:readonly PurchaseRow[],events:readonly TrailerEvent[]):PurchaseRow[]{
 const done=new Set<string>();
 return rows.flatMap(row=>{
  const routeId=row.routeId,received=routeId?trailerState(events,routeId).received:null;
  if(!routeId||!received)return [row];
  if(done.has(routeId))return [];
  done.add(routeId);
  const own=rows.filter(r=>r.routeId===routeId);
  return received.map(line=>({...(own.find(r=>r.product===line.product)??row),product:line.product,crates:line.crates}));
 });
}

import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';

/**
 * Load adjustments saved by earlier sessions. Kept so those sessions can still be read; new records per trailer live
 * in trailerRecords.ts.
 */
export type CrateMix={type:string;crates:number|null};
export type LoadLine={product:string;crates:number;mix:CrateMix[]};
export type LoadAdjustment={rowId:string;route:string;supplier:string;product:string;guideCrates:number|null;lines:LoadLine[];reason:string;at:string;by?:string};
/** Crates of a route line and product already tied to origins or receptions; a declared load cannot go below them. */
export type UsedCrates=(rowId:string,product:string)=>number;
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isMix=(v:unknown):v is CrateMix[]=>Array.isArray(v)&&v.length<=20&&v.every(c=>object(c)&&text(c.type)&&(c.crates===null||uint(c.crates)));
export function parseAdjustments(raw:unknown):LoadAdjustment[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>500)return null;
 const out:LoadAdjustment[]=[];
 for(const x of raw){
  if(!object(x)||!text(x.rowId)||!text(x.route)||!text(x.supplier)||!text(x.product)||!(x.guideCrates===null||uint(x.guideCrates))||typeof x.reason!=='string'||!text(x.at))return null;
  // Sessions saved earlier carry one product, one quantity and one optional crate type.
  const lines:unknown=x.lines??[{product:x.loadProduct,crates:x.crates,mix:typeof x.crateType==='string'&&x.crateType?[{type:x.crateType,crates:null}]:[]}];
  if(!Array.isArray(lines)||!lines.length||lines.length>20||!lines.every(l=>object(l)&&text(l.product)&&uint(l.crates)&&isMix(l.mix)))return null;
  out.push({rowId:x.rowId,route:x.route,supplier:x.supplier,product:x.product,guideCrates:x.guideCrates as number|null,lines:(lines as LoadLine[]).map(l=>({product:l.product,crates:l.crates,mix:l.mix.map(c=>({type:c.type,crates:c.crates}))})),reason:x.reason,at:x.at,...(typeof x.by==='string'&&x.by.length<=64?{by:x.by}:{})});
 }
 return out;
}
export const effectiveAdjustments=(history:readonly LoadAdjustment[])=>[...new Map(history.map(a=>[a.rowId,a])).values()];
/** Supply lines as declared. Each declared product is its own supply line of the same T1 route line. */
export function applyAdjustments(rows:readonly PurchaseRow[],history:readonly LoadAdjustment[]):PurchaseRow[]{
 const current=effectiveAdjustments(history);
 return rows.flatMap(row=>{const a=current.find(x=>x.rowId===row.id);return a?a.lines.map(l=>({...row,product:l.product,crates:l.crates})):[row];});
}
export const shortProduct=(product:string)=>product.replace(/^[A-Z]+-\d+\s*·\s*/,'').replace(/^Pollo\s+/i,'');
export const describeMix=(mix:readonly CrateMix[])=>{const quantified=mix.filter(c=>c.crates!==null),open=mix.filter(c=>c.crates===null);return [...quantified.map(c=>c.type+': '+c.crates),...(open.length?[open.map(c=>c.type).join(' · ')+': por determinar']:[])].join(' · ')||'—';};


import {shortProduct} from './LoadAdjustments';
/** kg/ave ranges per product, read from the T1 product catalogue. They only raise a non-blocking alert. */
export type WeightRange={min:number;max:number};
export type WeightRanges=Record<string,WeightRange>;
const valid=(v:unknown):v is WeightRange=>{const r=v as WeightRange|null;return !!r&&typeof r==='object'&&Number.isFinite(r.min)&&Number.isFinite(r.max)&&r.min>0&&r.max>=r.min;};
export function parseWeightRanges(raw:unknown):WeightRanges{
 return raw&&typeof raw==='object'&&!Array.isArray(raw)?Object.fromEntries(Object.entries(raw).filter(([,v])=>valid(v))) as WeightRanges:{};
}
export function weightAlert(ranges:WeightRanges,product:string,net:number,birds:number|undefined):string|null{
 const range=ranges[product];
 if(!range||!birds||birds<=0)return null;
 const average=net/birds;
 return average<range.min||average>range.max?`Alerta: ${average.toFixed(2)} kg/ave fuera del rango ${range.min}–${range.max}`:null;
}
/** Ranges of the T1 catalogue keyed like the station shows products. A product without a valid range raises no alert. */
export function catalogRanges(rows:readonly {name:unknown;weight_min_kg:unknown;weight_max_kg:unknown}[]):WeightRanges{
 return parseWeightRanges(Object.fromEntries(rows.flatMap(r=>typeof r.name==='string'&&r.weight_min_kg!==null&&r.weight_max_kg!==null?[[shortProduct(r.name),{min:Number(r.weight_min_kg),max:Number(r.weight_max_kg)}]]:[])));
}

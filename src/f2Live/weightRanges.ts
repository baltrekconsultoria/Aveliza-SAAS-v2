/** kg/ave ranges per product. Empty by default: Aveliza still has to provide the values. They only raise a non-blocking alert. */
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

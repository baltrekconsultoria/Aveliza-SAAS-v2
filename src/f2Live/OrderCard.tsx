import type {SalesOrder} from './SalesRead';
import {crateDivisor,planningCrates} from './crateEquivalence';
import {lineCells,lineParts,supplierKey,type GridState} from './SalesDemandGrid';

type Code='M'|'H'|'D'|'R'|'Cant.';
const codes:readonly Code[]=['M','H','Cant.','D','R'];
const isUnits=(unit:string|null)=>/^(und?s?|unidad(es)?)$/i.test(unit?.trim()??'');
/** Supplier breakdown in commercial units; planning crates are computed once per order line, never per split. */
export function orderBreakdown(order:SalesOrder,grid:GridState){
 const suppliers=new Map<string,{name:string;values:Map<Code,{amount:number;units:boolean}>}>();
 let crates=0,unconverted=0;
 for(const line of order.lines){
  const parts=Object.values(lineParts(line)),amount=parts.reduce((a,b)=>a+b,0),hen=crateDivisor(line.product_name,line.bird_type,line.supplier_name);
  // Pavo: cada sexo redondea por separado; el resto redondea una vez sobre el total de la línea.
  const each=(hen===2?parts:[amount]).map(n=>planningCrates(n,line.unit,line.product_name,line.bird_type,line.supplier_name));
  if(each.includes(null))unconverted+=amount;else crates+=each.reduce<number>((a,b)=>a+b!,0);
  for(const c of lineCells(grid,order.id,line)){
   if(!c.amount)continue;
   const code:Code=c.part==='male'?'M':c.part==='female'?'H':hen===6?'D':hen===10?'R':'Cant.',key=supplierKey(c.supplier);
   const entry=suppliers.get(key)??{name:c.supplier,values:new Map()};
   const value=entry.values.get(code)??{amount:0,units:isUnits(line.unit)};
   entry.values.set(code,{...value,amount:value.amount+c.amount});suppliers.set(key,entry);
  }
 }
 const onlyHens=(values:Map<Code,unknown>)=>[...values.keys()].every(k=>k==='D'||k==='R');
 const rows=[...suppliers.values()].sort((a,b)=>Number(onlyHens(a.values))-Number(onlyHens(b.values))).map(s=>({name:s.name,values:codes.flatMap(code=>{const v=s.values.get(code);return v?[code+' '+v.amount+(v.units?' und':'')]:[];})}));
 return {crates,unconverted,rows};
}
export function OrderCardBody({order,zone,grid}:{order:SalesOrder;zone:string;grid:GridState}){
 const {crates,unconverted,rows}=orderBreakdown(order,grid);
 return <span className="block">
  <span className="flex items-start gap-2"><span className="mr-auto"><b className="block text-base uppercase">{order.customer_name||'Cliente no disponible'}</b><span className="block text-xs">{zone} · {order.display_label||'Referencia no disponible'}</span></span><span className="rounded bg-zinc-900 px-2 py-1 text-center text-white"><b className="block text-xl leading-none">{crates}</b><span className="text-[10px]">jabas</span></span></span>
  {rows.map(r=><span key={r.name} className="mt-1 flex justify-between gap-2 border-t border-zinc-300 text-sm"><span className="uppercase">{r.name}</span><b>{r.values.join('  ')}</b></span>)}
  {unconverted>0&&<span className="block text-xs">{unconverted} unidad(es) sin equivalencia en jabas</span>}
 </span>;
}

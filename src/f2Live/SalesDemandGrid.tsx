import {Fragment,useState} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import type {SalesLine,SalesOrder} from './SalesRead';
import {planningCrates} from './crateEquivalence';
import {zoneLabel,type Zones} from './zoneModel';

export type LineDistribution={crates:number;male:number|null;female:number|null;trailers:string[]};
export type GridPart='male'|'female'|'quantity';
/** Operational distribution of one order line across suppliers. The commercial order is never modified. */
export type GridCell={orderId:string;lineId:string;supplier:string;part:GridPart;amount:number};
export type GridState={cells:GridCell[];sequence:string[]};
export const emptyGrid=():GridState=>({cells:[],sequence:[]});
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
export function parseGrid(raw:unknown):GridState|null{
 if(raw===undefined)return emptyGrid();
 const x=raw as GridState;
 if(!x||typeof x!=='object'||!Array.isArray(x.cells)||!Array.isArray(x.sequence)||x.cells.length>2000||x.sequence.length>500||!x.sequence.every(text))return null;
 if(!x.cells.every(c=>c&&text(c.orderId)&&text(c.lineId)&&text(c.supplier)&&['male','female','quantity'].includes(c.part)&&Number.isSafeInteger(c.amount)&&c.amount>=0))return null;
 return {cells:x.cells.map(c=>({orderId:c.orderId,lineId:c.lineId,supplier:c.supplier,part:c.part,amount:c.amount})),sequence:[...x.sequence]};
}
/** Filter only the already loaded orders, without changing their identity or values. */
export function filterLoadedOrders(orders:readonly SalesOrder[],query:string){
 const term=query.trim().toLocaleLowerCase('es');
 return term?orders.filter(order=>[order.customer_name,order.display_label,order.sales_status].some(value=>value?.toLocaleLowerCase('es').includes(term))):orders;
}
export const supplierKey=(name:string)=>name.normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').replace(/\b(S A C|SAC|S A|SA|E I R L|EIRL|S R L|SRL)\b/g,'').trim()||name;
const PARTS:readonly GridPart[]=['male','female','quantity'];
const partLabel={male:'M',female:'H',quantity:'Cant.'} as const;
const supplyPart=(product:string):GridPart=>/hembra/i.test(product)?'female':/macho/i.test(product)?'male':'quantity';
/** Independent commercial components of a line; an empty field means nothing was ordered in it. */
export function lineParts(line:SalesLine):Partial<Record<GridPart,number>>{
 const male=line.male_quantity??0,female=line.female_quantity??0,quantity=line.quantity??0,out:Partial<Record<GridPart,number>>={};
 if(male>0)out.male=male;if(female>0)out.female=female;
 // Cantidad general (gallinas o Brasa) no es M+H: con M/H no se ofrece como demanda adicional.
 if(quantity>0&&male+female===0)out.quantity=quantity;
 return out;
}
const orderSupplier=(line:SalesLine)=>line.supplier_name?.trim()||'Proveedor no informado';
/** Cells in force for a line: the saved distribution, or the order as placed with its own supplier. */
export function lineCells(grid:GridState,orderId:string,line:SalesLine):GridCell[]{
 const saved=grid.cells.filter(c=>c.orderId===orderId&&c.lineId===line.id);
 return saved.length?saved:(Object.entries(lineParts(line)) as [GridPart,number][]).map(([part,amount])=>({orderId,lineId:line.id,supplier:orderSupplier(line),part,amount}));
}

type Props={orders:readonly SalesOrder[];date:string;distributed?:ReadonlyMap<string,LineDistribution>;zones?:Zones;supply?:readonly PurchaseRow[];grid?:GridState;onChange?:(next:GridState)=>void};
const cell='border border-zinc-300 px-1 py-1';
const move='min-h-11 min-w-11 rounded border border-zinc-400 bg-white text-base font-bold disabled:opacity-30';
const zoneColors=['bg-sky-100','bg-amber-100','bg-emerald-100','bg-violet-100','bg-rose-100','bg-lime-100','bg-orange-100','bg-cyan-100'];
export function SalesDemandGrid({orders,date,distributed,zones,supply=[],grid=emptyGrid(),onChange}:Props){
 const [query,setQuery]=useState(''),[notice,setNotice]=useState('');
 const position=(id:string)=>{const i=grid.sequence.indexOf(id);return i<0?grid.sequence.length:i;};
 const shown=[...filterLoadedOrders(orders,query)].sort((a,b)=>zoneLabel(zones,a.id).localeCompare(zoneLabel(zones,b.id),'es')||position(a.id)-position(b.id));
 const zoneNames=[...new Set(shown.map(o=>zoneLabel(zones,o.id)))];
 const allCells=orders.flatMap(o=>o.lines.flatMap(line=>lineCells(grid,o.id,line).map(c=>({...c,line}))));
 const suppliers=new Map<string,string>();
 supply.forEach(r=>{const k=supplierKey(r.supplier);if(!suppliers.has(k))suppliers.set(k,r.supplier);});
 orders.forEach(o=>o.lines.forEach(line=>{const k=supplierKey(orderSupplier(line));if(!suppliers.has(k))suppliers.set(k,orderSupplier(line));}));
 const used=new Set<string>([...supply.map(r=>supplierKey(r.supplier)+'|'+supplyPart(r.product)),...allCells.map(c=>supplierKey(c.supplier)+'|'+c.part)]);
 // Every supplier offers M and H so a quantity can be moved to it; Cant. only where the day has such amounts.
 const anyQuantity=[...used].some(k=>k.endsWith('|quantity'));
 const columns=[...suppliers].flatMap(([key,name])=>PARTS.filter(part=>part!=='quantity'||anyQuantity).map(part=>({key,name,part})));
 const programmed=(key:string,part:GridPart)=>supply.filter(r=>supplierKey(r.supplier)===key&&supplyPart(r.product)===part).reduce((n,r)=>n+(r.crates??0),0);
 let unconverted=0;
 const demand=new Map<string,number>();
 for(const c of allCells){const crates=planningCrates(c.amount,c.line.unit,c.line.product_name,c.line.bird_type);if(crates===null){if(c.amount>0)unconverted++;continue;}const k=supplierKey(c.supplier)+'|'+c.part;demand.set(k,(demand.get(k)??0)+crates);}
 function setCell(orderId:string,line:SalesLine,key:string,part:GridPart,raw:string){
  if(!onChange)return;
  if(!/^\d{0,6}$/.test(raw.trim())){setNotice('Indique un número entero.');return;}
  const amount=Number(raw.trim()||0),current=lineCells(grid,orderId,line),ordered=lineParts(line)[part]??0;
  const others=current.filter(c=>!(supplierKey(c.supplier)===key&&c.part===part)),taken=others.filter(c=>c.part===part).reduce((n,c)=>n+c.amount,0);
  if(taken+amount>ordered){setNotice(`Supera lo pedido (${ordered} ${partLabel[part]}). Reduzca primero la cantidad en otro proveedor.`);return;}
  setNotice('');
  onChange({...grid,cells:[...grid.cells.filter(c=>!(c.orderId===orderId&&c.lineId===line.id)),...others,{orderId,lineId:line.id,supplier:suppliers.get(key)!,part,amount}]});
 }
 function shift(zone:string,id:string,by:-1|1){
  const ids=shown.filter(o=>zoneLabel(zones,o.id)===zone).map(o=>o.id),i=ids.indexOf(id),j=i+by;if(j<0||j>=ids.length||!onChange)return;
  [ids[i],ids[j]]=[ids[j],ids[i]];
  onChange({...grid,sequence:[...grid.sequence.filter(x=>!ids.includes(x)),...ids]});
 }
 const restore=(orderId:string,lineId:string)=>onChange?.({...grid,cells:grid.cells.filter(c=>!(c.orderId===orderId&&c.lineId===lineId))});
 const fixed=['Orden','Hora','Cliente / pedido','Tipo de pedido','Medida'];
 const balanceRow=(label:string,value:(key:string,part:GridPart)=>number,difference=false)=><tr className="bg-zinc-100 font-semibold"><th className={cell+' text-right'} colSpan={fixed.length}>{label}</th>{columns.map(c=>{const n=value(c.key,c.part),relevant=used.has(c.key+'|'+c.part);return <td key={c.key+c.part} aria-label={label+' '+c.name+' '+partLabel[c.part]} className={cell+' text-center'+(difference&&n<0?' bg-red-200 text-red-900':'')}>{relevant?n:''}</td>;})}<td className={cell} colSpan={3}/></tr>;
 return <section aria-label="Grilla de ventas" className="f2-sales-demand-grid space-y-2 rounded-xl border border-slate-300 bg-white p-2 text-slate-950">
  <header className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-bold">Grilla de Ventas</h2><span className="text-sm">Jornada {date} · {shown.length} pedidos</span>
   <label className="ml-auto text-sm">Filtrar pedidos cargados <input type="search" value={query} onChange={e=>setQuery(e.target.value)} className="min-h-11 rounded border border-slate-400 px-2" /></label></header>
  {notice&&<p role="alert" className="rounded border border-red-400 bg-red-50 p-2 text-sm font-semibold text-red-900">{notice}</p>}
  {shown.length===0&&<p>{orders.length?'Ningún pedido cargado coincide con el filtro.':'No hay pedidos verificados de esta jornada. La ausencia no acredita que no existan pedidos.'}</p>}
  {(shown.length>0||supply.length>0)&&<div className="max-h-[75vh] max-w-full overflow-auto"><table className="w-full border-collapse text-sm">
   <thead className="sticky top-0 bg-zinc-200"><tr>{fixed.map(x=><th key={x} rowSpan={2} className={cell}>{x}</th>)}{[...suppliers].map(([key,name])=><th key={key} colSpan={columns.filter(c=>c.key===key).length} className={cell}>{name}</th>)}<th rowSpan={2} className={cell}>Total</th><th rowSpan={2} className={cell}>Sin distribuir</th><th rowSpan={2} className={cell}>Camión</th></tr>
    <tr>{columns.map(c=><th key={c.key+c.part} className={cell}>{partLabel[c.part]}</th>)}</tr></thead>
   <tbody>
    {balanceRow('Programado (jabas)',programmed)}
    {balanceRow('Pedidos (jabas)',(k,p)=>demand.get(k+'|'+p)??0)}
    {balanceRow('Diferencia',(k,p)=>programmed(k,p)-(demand.get(k+'|'+p)??0),true)}
    {zoneNames.map((zone,z)=>{const own=shown.filter(o=>zoneLabel(zones,o.id)===zone),color=zoneColors[z%zoneColors.length];
     const zoneCrates=own.flatMap(o=>o.lines.flatMap(line=>lineCells(grid,o.id,line).map(c=>planningCrates(c.amount,line.unit,line.product_name,line.bird_type)??0))).reduce((a,b)=>a+b,0);
     return <Fragment key={zone}>
      <tr className={color}><th colSpan={fixed.length+columns.length+3} className={cell+' text-left text-base'}>{zone} · {own.length} pedido(s) · {zoneCrates} jabas</th></tr>
      {own.map((order,i)=>order.lines.map((line,li)=>{const parts=lineParts(line),current=lineCells(grid,order.id,line),assigned=current.reduce((n,c)=>n+c.amount,0),ordered=Object.values(parts).reduce((a,b)=>a+b,0),changed=grid.cells.some(c=>c.orderId===order.id&&c.lineId===line.id),truck=distributed?.get(order.id+'|'+line.id),name=order.customer_name||'Cliente no informado';
       return <tr key={order.id+'|'+line.id}>
        <td className={cell+' '+color+' whitespace-nowrap'}>{li===0&&<><button type="button" className={move} aria-label={'Subir '+name} disabled={i===0||!onChange} onClick={()=>shift(zone,order.id,-1)}>▲</button><button type="button" className={move} aria-label={'Bajar '+name} disabled={i===own.length-1||!onChange} onClick={()=>shift(zone,order.id,1)}>▼</button></>}</td>
        <td className={cell}>—</td>
        <td className={cell}><strong>{li===0?name:''}</strong><div className="text-xs">{order.display_label} · {line.product_name}</div></td>
        <td className={cell}>—</td>
        <td className={cell}>{line.unit||'—'}</td>
        {columns.map(c=>{const applies=(parts[c.part]??0)>0,value=current.filter(x=>supplierKey(x.supplier)===c.key&&x.part===c.part).reduce((n,x)=>n+x.amount,0);
         return <td key={c.key+c.part} className={cell+' text-center'}>{applies?<input aria-label={`${name} ${line.product_name} · ${c.name} ${partLabel[c.part]}`} inputMode="numeric" readOnly={!onChange} className={'min-h-11 w-14 rounded border text-center text-base font-bold '+(value?'border-blue-600 bg-blue-50':'border-zinc-300 bg-white')} value={value||''} onFocus={e=>e.target.select()} onChange={e=>setCell(order.id,line,c.key,c.part,e.target.value)}/>:null}</td>;})}
        <td className={cell+' text-center font-bold'}>{ordered||'—'}</td>
        <td className={cell+' text-center'+(ordered-assigned?' bg-amber-100 font-bold':'')}>{ordered-assigned}{changed&&<button type="button" className="ml-1 min-h-11 rounded border border-zinc-400 px-2 text-xs" aria-label={'Volver al pedido '+name} onClick={()=>restore(order.id,line.id)}>↺</button>}</td>
        <td className={cell}>{truck?<>{truck.crates} jabas · {truck.trailers.join(', ')}</>:'Sin asignar'}</td>
       </tr>;}))}
     </Fragment>;})}
   </tbody></table></div>}
  <p className="text-xs">Programado es la carga declarada de los tráilers, no stock físico. Editar distribuye el pedido entre proveedores; el pedido comercial no cambia. Hora y tipo de pedido no vienen en la fuente actual.{unconverted?` ${unconverted} cantidad(es) en unidades sin equivalencia confirmada quedan fuera del balance en jabas.`:''}</p>
 </section>;
}

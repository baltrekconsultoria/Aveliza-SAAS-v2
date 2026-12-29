import {Fragment,useRef,useState,type PointerEvent,type ReactNode} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {WarehouseT2QaNumericTouchPad,qaNumericTouchConfirmClass} from '../features/warehouseT2/WarehouseT2QaNumericTouchPad';
import type {SalesLine,SalesOrder} from './SalesRead';
import {isUnitCount,lineDivisor,splitCrates,verifiedGeneral} from './crateEquivalence';
import {zoneLabel,zonePending,type Zones} from './zoneModel';

export type LineDistribution={crates:number;male:number|null;female:number|null;trailers:string[]};
export type GridPart='male'|'female'|'quantity';
/** Operational distribution of one order line across suppliers. The commercial order is never modified. */
export type GridCell={orderId:string;lineId:string;supplier:string;part:GridPart;amount:number};
/** M+H por encima de lo pedido, confirmado por quien lo hizo: conserva el original, lo modificado y la diferencia. */
export type GridConfirmation={orderId:string;lineId:string;original:number;modified:number;difference:number;by:string;at:string};
export type GridState={cells:GridCell[];sequence:string[];zones?:string[];confirmed?:GridConfirmation[]};
export const emptyGrid=():GridState=>({cells:[],sequence:[]});
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
export function parseGrid(raw:unknown):GridState|null{
 if(raw===undefined)return emptyGrid();
 const x=raw as GridState;
 if(!x||typeof x!=='object'||!Array.isArray(x.cells)||!Array.isArray(x.sequence)||x.cells.length>2000||x.sequence.length>500||!x.sequence.every(text))return null;
 if(x.zones!==undefined&&(!Array.isArray(x.zones)||x.zones.length>200||!x.zones.every(text)))return null;
 if(!x.cells.every(c=>c&&text(c.orderId)&&text(c.lineId)&&text(c.supplier)&&['male','female','quantity'].includes(c.part)&&Number.isSafeInteger(c.amount)&&c.amount>=0))return null;
 const ok=(v:unknown):v is GridConfirmation=>!!v&&typeof v==='object'&&text((v as GridConfirmation).orderId)&&text((v as GridConfirmation).lineId)&&text((v as GridConfirmation).by)&&text((v as GridConfirmation).at)
  &&[(v as GridConfirmation).original,(v as GridConfirmation).modified].every(n=>Number.isSafeInteger(n)&&n>=0)&&(v as GridConfirmation).difference===(v as GridConfirmation).modified-(v as GridConfirmation).original;
 if(x.confirmed!==undefined&&(!Array.isArray(x.confirmed)||x.confirmed.length>500||!x.confirmed.every(ok)))return null;
 return {cells:x.cells.map(c=>({orderId:c.orderId,lineId:c.lineId,supplier:c.supplier,part:c.part,amount:c.amount})),sequence:[...x.sequence],...(x.zones?{zones:[...x.zones]}:{}),...(x.confirmed?.length?{confirmed:x.confirmed.map(c=>({orderId:c.orderId,lineId:c.lineId,original:c.original,modified:c.modified,difference:c.difference,by:c.by,at:c.at}))}:{})};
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
 if(quantity>0&&verifiedGeneral(quantity,male,female,line.product_name,line.bird_type,line.supplier_name)>0)out.quantity=quantity;
 return out;
}
/** La proporción M/H solo se redistribuye en líneas con composición por sexo cuyo producto no lo fija. */
export const sexAdjustable=(line:SalesLine)=>(line.male_quantity??0)+(line.female_quantity??0)>0&&!/macho|hembra/i.test(line.product_name??'');
const orderSupplier=(line:SalesLine)=>line.supplier_name?.trim()||'Proveedor no informado';
/** Cells in force for a line: the saved distribution, or the order as placed with its own supplier. */
export function lineCells(grid:GridState,orderId:string,line:SalesLine):GridCell[]{
 const saved=grid.cells.filter(c=>c.orderId===orderId&&c.lineId===line.id);
 return saved.length?saved:(Object.entries(lineParts(line)) as [GridPart,number][]).map(([part,amount])=>({orderId,lineId:line.id,supplier:orderSupplier(line),part,amount}));
}

/** Jabas de cada celda de una línea; null si la unidad no tiene equivalencia. Distribuir entre proveedores no suma jabas. */
export function cellCrates(cells:readonly GridCell[],line:SalesLine){
 const split=(list:readonly GridCell[])=>splitCrates(list.map(c=>c.amount),line.unit,line.product_name,line.bird_type,line.supplier_name,line.purchase_densities);
 if(!isUnitCount(line.unit)||!lineDivisor(line))return split(cells);
 // En unidades cada componente (macho, hembra, general) redondea por separado.
 const out=cells.map(()=>0);
 for(const part of new Set(cells.map(c=>c.part))){const at=cells.flatMap((c,i)=>c.part===part?[i]:[]);split(at.map(i=>cells[i]))!.forEach((n,i)=>{out[at[i]]=n;});}
 return out;
}

export type GridSave={dirty:boolean;busy:boolean;failed:boolean;restoring:boolean;notice:string;onSave:()=>void};
type Props={orders:readonly SalesOrder[];date:string;distributed?:ReadonlyMap<string,LineDistribution>;zones?:Zones;supply?:readonly PurchaseRow[];grid?:GridState;onChange?:(next:GridState)=>void;save?:GridSave;toolbar?:ReactNode;sexRedistribution?:boolean;author?:string};
type Editing={orderId:string;line:SalesLine;key:string;part:GridPart;label:string;draft:string};
type Drag={kind:'order'|'zone';id:string;zone:string};
const cell='border border-zinc-300 px-1 py-1';
const move='min-h-11 min-w-11 rounded border border-zinc-400 bg-white text-base font-bold disabled:opacity-30';
const zoneColors=['bg-sky-100','bg-amber-100','bg-emerald-100','bg-violet-100','bg-rose-100','bg-lime-100','bg-orange-100','bg-cyan-100'];
export function SalesDemandGrid({orders,date,distributed,zones,supply=[],grid=emptyGrid(),onChange:change,save,toolbar,sexRedistribution=false,author='operador'}:Props){
 const [query,setQuery]=useState(''),[notice,setNotice]=useState(''),[editing,setEditing]=useState<Editing|null>(null),drag=useRef<Drag|null>(null);
 // Mientras se recupera lo guardado no se edita: hacerlo impediría recuperarlo.
 const onChange=save?.restoring?undefined:change;
 const position=(id:string)=>{const i=grid.sequence.indexOf(id);return i<0?grid.sequence.length:i;};
 const zonePosition=(zone:string)=>{const i=grid.zones?.indexOf(zone)??-1;return i<0?grid.zones?.length??0:i;};
 // Los pedidos sin zona logística identificada van al final, pendientes de clasificación.
 const shown=[...filterLoadedOrders(orders,query)].sort((a,b)=>Number(zonePending(zones,a.id))-Number(zonePending(zones,b.id))||zonePosition(zoneLabel(zones,a.id))-zonePosition(zoneLabel(zones,b.id))||zoneLabel(zones,a.id).localeCompare(zoneLabel(zones,b.id),'es')||position(a.id)-position(b.id));
 const zoneNames=[...new Set(shown.map(o=>zoneLabel(zones,o.id)))];
 const allCells=orders.flatMap(o=>o.lines.flatMap(line=>lineCells(grid,o.id,line).map(c=>({...c,line}))));
 // Columnas de la jornada: proveedores con programación y, además, los que aún tienen cantidades distribuidas.
 const suppliers=new Map<string,string>(),programmedKeys=new Set<string>();
 supply.forEach(r=>{const k=supplierKey(r.supplier);programmedKeys.add(k);if(!suppliers.has(k))suppliers.set(k,r.supplier);});
 allCells.forEach(c=>{const k=supplierKey(c.supplier);if(c.amount>0&&!suppliers.has(k))suppliers.set(k,c.supplier);});
 const used=new Set<string>([...supply.map(r=>supplierKey(r.supplier)+'|'+supplyPart(r.product)),...allCells.map(c=>supplierKey(c.supplier)+'|'+c.part)]);
 // Every supplier offers M and H so a quantity can be moved to it; Cant. only where the day has such amounts.
 const anyQuantity=[...used].some(k=>k.endsWith('|quantity'));
 const columns=[...suppliers].flatMap(([key,name])=>PARTS.filter(part=>part!=='quantity'||anyQuantity).map(part=>({key,name,part})));
 const programmed=(key:string,part:GridPart)=>supply.filter(r=>supplierKey(r.supplier)===key&&supplyPart(r.product)===part).reduce((n,r)=>n+(r.crates??0),0);
 let unconverted=0;
 const demand=new Map<string,number>();
 for(const o of orders)for(const line of o.lines){const cells=lineCells(grid,o.id,line),crates=cellCrates(cells,line);if(!crates){unconverted+=cells.filter(c=>c.amount>0).length;continue;}cells.forEach((c,i)=>{const k=supplierKey(c.supplier)+'|'+c.part;demand.set(k,(demand.get(k)??0)+crates[i]);});}
 const flexible=(line:SalesLine,part:GridPart)=>sexRedistribution&&part!=='quantity'&&sexAdjustable(line);
 function setCell(orderId:string,line:SalesLine,key:string,part:GridPart,raw:string){
  if(!onChange)return false;
  if(!/^\d{0,6}$/.test(raw.trim())){setNotice('Indique un número entero.');return false;}
  const amount=Number(raw.trim()||0),current=lineCells(grid,orderId,line),parts=lineParts(line),both=flexible(line,part),ordered=both?(parts.male??0)+(parts.female??0):parts[part]??0;
  const others=current.filter(c=>!(supplierKey(c.supplier)===key&&c.part===part)),taken=others.filter(c=>both?c.part!=='quantity':c.part===part).reduce((n,c)=>n+c.amount,0);
  const total=taken+amount;
  if(!both&&total>ordered){setNotice(`Supera lo pedido (${ordered} ${partLabel[part]}). Reduzca primero la cantidad en otro proveedor.`);return false;}
  const cells=[...others,{orderId,lineId:line.id,supplier:suppliers.get(key)!,part,amount}],orderedMH=(parts.male??0)+(parts.female??0),mhAfter=cells.filter(c=>c.part!=='quantity').reduce((n,c)=>n+c.amount,0);
  // Alterar el total M+H (al alza o a la baja) se permite, pero obliga a confirmarlo antes de guardar; una confirmación previa solo vale para el mismo total.
  const kept=(grid.confirmed??[]).filter(c=>!(c.orderId===orderId&&c.lineId===line.id)||(c.original===orderedMH&&c.modified===mhAfter&&mhAfter!==orderedMH));
  setNotice('');
  const {confirmed:_before,...rest}=grid;
  onChange({...rest,cells:[...grid.cells.filter(c=>!(c.orderId===orderId&&c.lineId===line.id)),...cells],...(kept.length?{confirmed:kept}:{})});
  return true;
 }
 const alteration=(orderId:string,line:SalesLine)=>{
  const lp=lineParts(line),original=(lp.male??0)+(lp.female??0);
  if(original===0||!grid.cells.some(c=>c.orderId===orderId&&c.lineId===line.id))return null;
  const modified=lineCells(grid,orderId,line).filter(c=>c.part!=='quantity').reduce((n,c)=>n+c.amount,0);
  return modified===original?null:{original,modified,difference:modified-original,confirmation:(grid.confirmed??[]).find(c=>c.orderId===orderId&&c.lineId===line.id&&c.original===original&&c.modified===modified)};
 };
 const unconfirmed=orders.flatMap(o=>o.lines.map(l=>alteration(o.id,l))).filter(a=>a&&!a.confirmation).length;
 function confirmTotal(orderId:string,line:SalesLine){
  const a=alteration(orderId,line);if(!a||!onChange)return;
  const entry:GridConfirmation={orderId,lineId:line.id,original:a.original,modified:a.modified,difference:a.difference,by:author,at:new Date().toISOString()};
  onChange({...grid,confirmed:[...(grid.confirmed??[]).filter(c=>!(c.orderId===orderId&&c.lineId===line.id)),entry]});
 }
 const zoneIds=(zone:string)=>shown.filter(o=>zoneLabel(zones,o.id)===zone).map(o=>o.id);
 const saveOrder=(ids:string[])=>onChange?.({...grid,sequence:[...grid.sequence.filter(x=>!ids.includes(x)),...ids]});
 function shift(zone:string,id:string,by:-1|1){
  const ids=zoneIds(zone),i=ids.indexOf(id),j=i+by;if(j<0||j>=ids.length||!onChange)return;
  [ids[i],ids[j]]=[ids[j],ids[i]];saveOrder(ids);
 }
 function shiftZone(zone:string,by:-1|1){
  const names=[...zoneNames],i=names.indexOf(zone),j=i+by;if(j<0||j>=names.length||!onChange)return;
  [names[i],names[j]]=[names[j],names[i]];onChange({...grid,zones:names});
 }
 /** Soltar sobre otro pedido de la misma zona, o sobre otra zona, coloca lo arrastrado en su lugar. */
 function drop(event:PointerEvent){
  const current=drag.current;drag.current=null;if(!current||!onChange)return;
  const target=document.elementFromPoint?.(event.clientX,event.clientY)?.closest<HTMLElement>('[data-zone]');if(!target)return;
  const list=current.kind==='zone'?[...zoneNames]:zoneIds(current.zone),to=current.kind==='zone'?target.dataset.zone!:target.dataset.order;
  if(!to||(current.kind==='order'&&target.dataset.zone!==current.zone))return;
  const from=list.indexOf(current.id),at=list.indexOf(to);if(from<0||at<0||from===at)return;
  list.splice(at,0,...list.splice(from,1));
  if(current.kind==='zone')onChange({...grid,zones:list});else saveOrder(list);
 }
 const handle=(item:Drag,label:string)=><button type="button" className={move+' touch-none cursor-grab'} aria-label={label} disabled={!onChange} onPointerDown={e=>{drag.current=item;e.currentTarget.setPointerCapture?.(e.pointerId);}} onPointerUp={drop} onPointerCancel={()=>{drag.current=null;}}>↕</button>;
 const restore=(orderId:string,lineId:string)=>{
  const {confirmed:_before,...rest}=grid,kept=(grid.confirmed??[]).filter(c=>!(c.orderId===orderId&&c.lineId===lineId));
  onChange?.({...rest,cells:grid.cells.filter(c=>!(c.orderId===orderId&&c.lineId===lineId)),...(kept.length?{confirmed:kept}:{})});
 };
 const fixed=['Orden','Hora','Cliente / pedido','Tipo de pedido','Medida'],trailing=5;
 const balanceRow=(label:string,value:(key:string,part:GridPart)=>number,difference=false)=><tr className="bg-zinc-100 font-semibold"><th className={cell+' text-right'} colSpan={fixed.length}>{label}</th>{columns.map(c=>{const n=value(c.key,c.part),relevant=used.has(c.key+'|'+c.part);return <td key={c.key+c.part} aria-label={label+' '+c.name+' '+partLabel[c.part]} className={cell+' text-center'+(difference&&n<0?' bg-red-200 text-red-900':'')}>{relevant?n:''}</td>;})}<td className={cell} colSpan={trailing}/></tr>;
 const state=!save?'':save.restoring?'Recuperando lo guardado: espere a que terminen de cargar los pedidos.':save.busy?'Guardando o consultando…':save.failed&&save.dirty?'NO GUARDADO. '+save.notice:unconfirmed?'Confirme el cambio de total M+H de '+unconfirmed+' línea(s) antes de guardar.':save.dirty?'Cambios sin guardar.':'Sin cambios pendientes.';
 return <section aria-label="Grilla de ventas" className="f2-sales-demand-grid space-y-1 rounded-xl border border-slate-300 bg-white p-2 text-slate-950">
  <header className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold">Grilla de Ventas</h2>{toolbar}<span className="text-sm">{toolbar?'':'Jornada '+date+' · '}{shown.length} pedidos</span>
   <label className="ml-auto text-sm">Filtrar pedidos cargados <input type="search" value={query} onChange={e=>setQuery(e.target.value)} className="min-h-11 rounded border border-slate-400 px-2" /></label>
   {save&&<button type="button" className="f2-grid-save min-h-11 rounded border border-blue-800 bg-blue-700 px-4 text-sm font-bold text-white disabled:border-slate-300 disabled:bg-slate-200" disabled={!save.dirty||save.busy||save.restoring||unconfirmed>0} onClick={save.onSave}>Guardar cambios</button>}</header>
  {save&&<p role="status" aria-label="Estado del guardado" className={'text-sm font-semibold '+(save.failed&&save.dirty?'text-red-800':save.dirty?'text-amber-800':'text-emerald-800')}>{state}</p>}
  {notice&&<p role="alert" className="rounded border border-red-400 bg-red-50 p-2 text-sm font-semibold text-red-900">{notice}</p>}
  {shown.length===0&&<p>{orders.length?'Ningún pedido cargado coincide con el filtro.':'No hay pedidos verificados de esta jornada. La ausencia no acredita que no existan pedidos.'}</p>}
  {(shown.length>0||supply.length>0)&&<div className="max-h-[80vh] max-w-full overflow-auto"><table className="w-full border-collapse text-sm">
   <thead className="sticky top-0 z-10 bg-zinc-200"><tr>{fixed.map(x=><th key={x} rowSpan={2} className={cell}>{x}</th>)}{[...suppliers].map(([key,name])=><th key={key} colSpan={columns.filter(c=>c.key===key).length} className={cell}>{name}{supply.length>0&&!programmedKeys.has(key)&&<div className="text-xs font-normal text-red-800">sin programación</div>}</th>)}<th rowSpan={2} className={cell}>Total</th><th rowSpan={2} className={cell}>Sin distribuir</th><th rowSpan={2} className={cell}>Camión</th><th rowSpan={2} className={cell}>Nombre del cliente</th><th rowSpan={2} className={cell}>Celular</th></tr>
    <tr>{columns.map(c=><th key={c.key+c.part} className={cell}>{partLabel[c.part]}</th>)}</tr></thead>
   <tbody>
    {balanceRow('Programado (jabas)',programmed)}
    {balanceRow('Pedidos (jabas)',(k,p)=>demand.get(k+'|'+p)??0)}
    {balanceRow('Diferencia',(k,p)=>programmed(k,p)-(demand.get(k+'|'+p)??0),true)}
    {zoneNames.map((zone,z)=>{const own=shown.filter(o=>zoneLabel(zones,o.id)===zone),color=zoneColors[z%zoneColors.length];
     const zoneCrates=own.flatMap(o=>o.lines.flatMap(line=>cellCrates(lineCells(grid,o.id,line),line)??[])).reduce((a,b)=>a+b,0),unclassified=!!own[0]&&zonePending(zones,own[0].id);
     return <Fragment key={zone}>
      <tr className={color} data-zone={zone}><th colSpan={fixed.length+columns.length+trailing} className={cell+' text-left text-base'}><span className="sticky left-1 inline-flex items-center gap-1">{handle({kind:'zone',id:zone,zone},'Arrastrar zona '+zone)}<button type="button" className={move} aria-label={'Subir zona '+zone} disabled={z===0||!onChange} onClick={()=>shiftZone(zone,-1)}>▲</button><button type="button" className={move} aria-label={'Bajar zona '+zone} disabled={z===zoneNames.length-1||!onChange} onClick={()=>shiftZone(zone,1)}>▼</button>{zone}{unclassified?' · pendiente de clasificación':''} · {own.length} pedido(s) · {zoneCrates} jabas</span></th></tr>
      {own.map((order,i)=>order.lines.map((line,li)=>{const parts=lineParts(line),current=lineCells(grid,order.id,line),assigned=current.reduce((n,c)=>n+c.amount,0),ordered=Object.values(parts).reduce((a,b)=>a+b,0),changed=grid.cells.some(c=>c.orderId===order.id&&c.lineId===line.id),truck=distributed?.get(order.id+'|'+line.id),name=order.customer_name||'Cliente no informado';
       return <tr key={order.id+'|'+line.id} data-zone={zone} data-order={order.id}>
        <td className={cell+' '+color+' whitespace-nowrap'}>{li===0&&<>{handle({kind:'order',id:order.id,zone},'Arrastrar '+name)}<button type="button" className={move} aria-label={'Subir '+name} disabled={i===0||!onChange} onClick={()=>shift(zone,order.id,-1)}>▲</button><button type="button" className={move} aria-label={'Bajar '+name} disabled={i===own.length-1||!onChange} onClick={()=>shift(zone,order.id,1)}>▼</button></>}</td>
        <td className={cell}>—</td>
        <td className={cell+' min-w-44'}><strong>{li===0?name:''}</strong><div className="text-xs">{order.display_label} · {line.product_name}</div>{(()=>{const a=alteration(order.id,line);if(!a)return null;const sg=a.difference>0?'+':'';return a.confirmation?<div className="text-xs font-bold text-amber-900">Total M+H alterado: pedido {a.original} → {a.modified} ({sg}{a.difference}) · confirmado</div>:<div role="alert" aria-label="Confirmar cambio del total" className="rounded border border-red-600 bg-red-50 p-1 text-xs font-bold text-red-900">ALERTA: el total M+H pasaría de {a.original} (pedido) a {a.modified} ({sg}{a.difference}). Sin confirmar no se puede guardar. <button type="button" className="f2-grid-save min-h-11 rounded border border-red-800 bg-red-700 px-2 text-white" disabled={!onChange} onClick={()=>confirmTotal(order.id,line)}>Confirmar cambio de total</button></div>;})()}</td>
        <td className={cell}>—</td>
        <td className={cell}>{line.unit||'—'}</td>
        {columns.map(c=>{const applies=(parts[c.part]??0)>0||flexible(line,c.part),value=current.filter(x=>supplierKey(x.supplier)===c.key&&x.part===c.part).reduce((n,x)=>n+x.amount,0),label=`${name} ${line.product_name} · ${c.name} ${partLabel[c.part]}`;
         return <td key={c.key+c.part} className={cell+' text-center'}>{applies?<input aria-label={label} inputMode="none" readOnly={!onChange} className={'min-h-11 w-14 rounded border text-center text-base font-bold '+(value?'border-blue-600 bg-blue-50':'border-zinc-300 bg-white')} value={value||''} onFocus={e=>{e.target.select();if(onChange)setEditing({orderId:order.id,line,key:c.key,part:c.part,label,draft:String(value||'')});}} onChange={e=>{if(setCell(order.id,line,c.key,c.part,e.target.value))setEditing(old=>old&&{...old,draft:e.target.value});}}/>:null}</td>;})}
        <td className={cell+' text-center font-bold'}>{ordered||'—'}</td>
        <td className={cell+' text-center'+(ordered-assigned?' bg-amber-100 font-bold':'')}>{ordered-assigned}{changed&&<button type="button" className="ml-1 min-h-11 rounded border border-zinc-400 px-2 text-xs" aria-label={'Volver al pedido '+name} disabled={!onChange} onClick={()=>restore(order.id,line.id)}>↺</button>}</td>
        <td className={cell}>{truck?<>{truck.crates} jabas · {truck.trailers.join(', ')}</>:'Sin asignar'}</td>
        <td className={cell+' whitespace-nowrap'}>{li===0?name:''}</td>
        <td className={cell+' whitespace-nowrap'}>{li===0?order.customer_phone||'—':''}</td>
       </tr>;}))}
     </Fragment>;})}
   </tbody></table></div>}
  {editing&&onChange&&<div role="dialog" aria-label="Cantidad" className="fixed bottom-2 right-2 z-20 w-64 rounded-lg border-2 border-blue-700 bg-white p-2 shadow-xl">
   <p className="text-xs font-semibold">{editing.label}</p><output aria-label="Cantidad a aplicar" className="block text-center text-2xl font-bold">{editing.draft||'0'}</output>
   <WarehouseT2QaNumericTouchPad resetKey={editing.label} label="Teclado numérico de la grilla" draft={editing.draft} onDraft={draft=>setEditing({...editing,draft})}>
    <div className="grid grid-cols-2 gap-1.5"><button type="button" className="min-h-11 rounded border border-zinc-500 text-sm font-bold" onClick={()=>setEditing(null)}>Cerrar</button><button type="button" className={qaNumericTouchConfirmClass+' f2-grid-save'} onClick={()=>{if(setCell(editing.orderId,editing.line,editing.key,editing.part,editing.draft))setEditing(null);}}>Aplicar</button></div>
   </WarehouseT2QaNumericTouchPad>
  </div>}
  <details className="text-xs"><summary className="cursor-pointer font-semibold">Notas de la grilla{unconverted?` · ${unconverted} cantidad(es) fuera del balance`:''}</summary><p>Programado es la carga declarada de los tráilers, no stock físico. Editar distribuye el pedido entre proveedores; el pedido comercial no cambia. Hora y tipo de pedido no vienen en las fuentes actuales.{unconverted?` ${unconverted} cantidad(es) en unidades sin equivalencia confirmada quedan fuera del balance en jabas.`:''}</p></details>
 </section>;
}

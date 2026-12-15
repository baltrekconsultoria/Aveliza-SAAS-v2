import {useState} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';

/** Evaluation record of what differs from the guide for one T1 route line. It never edits T1 or certifies receipt. */
export type LoadAdjustment={rowId:string;route:string;supplier:string;product:string;guideCrates:number|null;crateType:string;crates:number;loadProduct:string;reason:string;at:string};
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function parseAdjustments(raw:unknown):LoadAdjustment[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>500)return null;
 const out:LoadAdjustment[]=[];
 for(const item of raw){
  if(!item||typeof item!=='object'||Array.isArray(item))return null;const x=item as Record<string,unknown>;
  if(!text(x.rowId)||!text(x.route)||!text(x.supplier)||!text(x.product)||!(x.guideCrates===null||uint(x.guideCrates))||typeof x.crateType!=='string'||!uint(x.crates)||!text(x.loadProduct)||typeof x.reason!=='string'||!text(x.at)||out.some(o=>o.rowId===x.rowId))return null;
  out.push({rowId:x.rowId,route:x.route,supplier:x.supplier,product:x.product,guideCrates:x.guideCrates as number|null,crateType:x.crateType,crates:x.crates,loadProduct:x.loadProduct,reason:x.reason,at:x.at});
 }
 return out;
}
/** Supply lines as adjusted, so origins are capped by the adjusted load. */
export function applyAdjustments(rows:readonly PurchaseRow[],adjustments:readonly LoadAdjustment[]):PurchaseRow[]{
 return rows.map(row=>{const a=adjustments.find(x=>x.rowId===row.id);return a?{...row,crates:a.crates,product:a.loadProduct}:row;});
}
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
export function LoadAdjustments({rows,adjustments,onChange}:{rows:readonly PurchaseRow[];adjustments:readonly LoadAdjustment[];onChange:(next:LoadAdjustment[])=>void}){
 const [rowId,setRowId]=useState(''),[type,setType]=useState(''),[crates,setCrates]=useState(''),[product,setProduct]=useState(''),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 function choose(id:string){const row=rows.find(r=>r.id===id),current=adjustments.find(a=>a.rowId===id);setRowId(id);setType(current?.crateType??'');setCrates(String(current?.crates??row?.crates??''));setProduct(current?.loadProduct??row?.product??'');setReason(current?.reason??'');setNotice('');}
 function save(){
  const row=rows.find(r=>r.id===rowId);if(!row){setNotice('Seleccione una línea de carga.');return;}
  if(!/^\d+$/.test(crates.trim())||!product.trim()){setNotice('Indique producto y jabas (entero ≥ 0).');return;}
  const n=Number(crates);
  if((n!==row.crates||product.trim()!==row.product)&&!reason.trim()){setNotice('Indique el motivo de la diferencia con la guía.');return;}
  onChange([...adjustments.filter(a=>a.rowId!==row.id),{rowId:row.id,route:row.route,supplier:row.supplier,product:row.product,guideCrates:row.crates,crateType:type,crates:n,loadProduct:product.trim(),reason:reason.trim(),at:new Date().toISOString()}]);
  setRowId('');setNotice('Ajuste registrado en la evaluación. Guárdela para conservarlo.');
 }
 return <section aria-label="Ajuste de carga" className="space-y-2 rounded border border-cyan-700 bg-cyan-50 p-2 text-sm text-zinc-950">
  <h3 className="font-bold">Carga frente a guía</h3>
  <p>Registro de evaluación: no modifica T1 ni certifica recepción. «Guía» es lo programado en la ruta.</p>
  {adjustments.length>0&&<ul>{adjustments.map(a=>{const changed=a.crates!==a.guideCrates||a.loadProduct!==a.product;return <li key={a.rowId} className="mt-1 flex flex-wrap items-center gap-2"><span>{a.supplier} · {a.route} · guía: {a.product}, {a.guideCrates??'sin informar'} jabas → carga: {a.loadProduct}, {a.crates} jabas{a.crateType&&' · jaba '+a.crateType}</span>{changed&&<strong className="rounded bg-amber-200 px-1">DIFERENCIA · {a.reason}</strong>}<button type="button" className={button} onClick={()=>onChange(adjustments.filter(x=>x.rowId!==a.rowId))}>Quitar ajuste</button></li>;})}</ul>}
  {rows.length===0?<p>Consulte las rutas T1 de la jornada para ajustar una carga.</p>:<div className="flex flex-wrap items-end gap-2">
   <label>Línea de carga <select aria-label="Línea de carga" value={rowId} onChange={e=>choose(e.target.value)}><option value="">Seleccione</option>{rows.map(r=><option key={r.id} value={r.id}>{r.supplier} · {r.product} · {r.route}{r.trailer?' · tráiler '+r.trailer:r.plate?' · placa '+r.plate:''} · {r.crates??'sin informar'} jabas</option>)}</select></label>
   <label>Tipo de jaba <select aria-label="Tipo de jaba de la carga" value={type} onChange={e=>setType(e.target.value)}><option value="">Sin indicar</option>{warehouseT2QaCrateTypes.filter(x=>x.code!=='SE').map(x=><option key={x.code} value={x.code}>{x.code}</option>)}</select></label>
   <label>Jabas cargadas <input aria-label="Jabas cargadas" className="w-20" inputMode="numeric" value={crates} onChange={e=>setCrates(e.target.value)}/></label>
   <label>Producto cargado <input aria-label="Producto cargado" value={product} maxLength={120} onChange={e=>setProduct(e.target.value)}/></label>
   <label>Motivo <input aria-label="Motivo del ajuste" value={reason} maxLength={200} onChange={e=>setReason(e.target.value)}/></label>
   <button type="button" className={button} onClick={save}>Registrar ajuste</button>
  </div>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}

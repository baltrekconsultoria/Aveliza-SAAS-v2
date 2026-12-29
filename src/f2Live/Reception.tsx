import {useState} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {findWarehouseT2QaCrateType,selectableCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import {activeReceptions,receivedByLine,receivedKgByRoute,shrinkage,stockLines,type CrossDock,type Destination,type OperationRecords} from './operationRecords';

const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
const field='w-24 rounded border p-1';
const whole=(v:string)=>/^\d{1,7}$/.test(v.trim())?Number(v):null;
const decimal=(v:string)=>/^\d{1,7}(\.\d{1,3})?$/.test(v.trim().replace(',','.'))?Number(v.trim().replace(',','.')):null;
export const warehouseName=(d:Destination)=>d==='temporal'?'Temporal':'Fijo';
export const signed=(initial:number,final:number)=>{const s=shrinkage(initial,final);return (s.kg>0?'+':'')+s.kg.toFixed(2)+' kg'+(s.percent===null?'':' ('+(s.percent>0?'+':'')+s.percent.toFixed(2)+' %)');};

export function Reception({rows,records,cross,onChange}:{rows:readonly PurchaseRow[];records:OperationRecords;cross:readonly CrossDock[];onChange:(next:OperationRecords)=>void}){
 const [rowId,setRowId]=useState(''),[destination,setDestination]=useState<Destination>('temporal'),[type,setType]=useState(''),[crates,setCrates]=useState(''),[birds,setBirds]=useState(''),[gross,setGross]=useState(''),[dead,setDead]=useState(''),[deadKg,setDeadKg]=useState(''),[notice,setNotice]=useState('');
 const [voiding,setVoiding]=useState(''),[reason,setReason]=useState(''),[guide,setGuide]=useState<Record<string,string>>({});
 const closed=new Set(records.receptionClosures.map(c=>c.routeId)),tare=findWarehouseT2QaCrateType(type)?.tareKg??null;
 const routes=[...new Map<string,string>([...rows.flatMap(r=>r.routeId?[[r.routeId,r.route] as [string,string]]:[]),...records.receptions.map(r=>[r.routeId,r.route] as [string,string])]).entries()];
 function register(){
  const row=rows.find(r=>r.id+'|'+r.product===rowId),n=whole(crates),units=whole(birds),weight=decimal(gross),deadUnits=dead.trim()?whole(dead):0,deadWeight=deadKg.trim()?decimal(deadKg):0;
  if(!row?.routeId){setNotice('Seleccione una línea de ruta.');return;}
  if(closed.has(row.routeId)){setNotice('La recepción de esta ruta está cerrada.');return;}
  // No weight without quantity (guide, rule 2): crates, birds and weight travel together.
  if(tare===null||!n||!units||weight===null){setNotice('Indique tipo de jaba, jabas, aves y peso bruto.');return;}
  if(weight<=n*tare){setNotice('El peso bruto debe ser mayor que la tara ('+(n*tare).toFixed(2)+' kg).');return;}
  if(deadUnits===null||deadWeight===null||(deadUnits>0)!==(deadWeight>0)){setNotice('Las aves muertas se registran con su cantidad y su peso.');return;}
  onChange({...records,receptions:[...records.receptions,{id:crypto.randomUUID(),rowId:row.id,routeId:row.routeId,route:row.route,supplier:row.supplier,product:row.product,destination,crates:n,crateType:type,birds:units,tarePerCrate:tare,gross:weight,net:Number((weight-n*tare).toFixed(3)),deadBirds:deadUnits,deadKg:deadWeight,at:new Date().toISOString(),...(row.order?{purchase:row.order}:{})}]});
  setCrates('');setBirds('');setGross('');setDead('');setDeadKg('');setNotice('Recepción registrada en la evaluación. Guárdela para conservarla.');
 }
 function annul(id:string){
  if(!reason.trim()){setNotice('Indique el motivo de la anulación.');return;}
  onChange({...records,receptionAnnulments:[...records.receptionAnnulments,{captureId:id,reason:reason.trim(),at:new Date().toISOString()}]});
  setVoiding('');setReason('');setNotice('Pesada de recepción anulada; se conserva en el historial.');
 }
 function close(routeId:string,route:string){
  const value=decimal(guide[routeId]??''),received=receivedKgByRoute(records,cross,routeId);
  if(value===null||value<=0){setNotice('Indique los kilos de la guía de la ruta '+route+'.');return;}
  if(received<=0){setNotice('No hay pesadas recibidas de la ruta '+route+'.');return;}
  onChange({...records,receptionClosures:[...records.receptionClosures,{routeId,route,guideKg:value,receivedKg:Number(received.toFixed(3)),at:new Date().toISOString()}]});
  setNotice('Recepción de '+route+' cerrada en la evaluación.');
 }
 const lines=rows.filter(r=>r.routeId);
 return <section aria-label="Recepción de compras" className="space-y-2 rounded border border-cyan-700 bg-cyan-50 p-2 text-sm text-zinc-950">
  <h3 className="font-bold">Recepción al descargar</h3>
  <p>Registro de evaluación con peso ingresado a mano. No modifica T1 ni el inventario productivo. El despacho directo desde una ruta (cross-docking) cuenta como recibido sin pesarse dos veces.</p>
  {lines.length===0?<p>Consulte las rutas T1 de la jornada para registrar la recepción.</p>:<>
   <ul>{lines.map(r=>{const got=receivedByLine(records,cross,r.id,r.product),expected=r.crates!==null&&r.density!==null?r.crates*r.density:null;return <li key={r.id+'|'+r.product}>{r.supplier} · {r.product} · {r.route} · previsto {r.crates??'sin informar'} jabas → recibido {got.crates} jabas · {got.kg.toFixed(2)} kg{got.birds>0&&' · '+got.birds+' aves pesadas en almacén'}{expected!==null&&' (previstas '+Math.round(expected)+' en la línea)'}{got.deadBirds>0&&' · mortandad '+got.deadBirds+' aves ('+(got.deadBirds/(got.birds+got.deadBirds)*100).toFixed(2)+' %)'}{r.crates!==null&&got.crates>r.crates&&<strong className="ml-1 rounded bg-amber-200 px-1">SUPERA LO PREVISTO</strong>}</li>;})}</ul>
   <div className="flex flex-wrap items-end gap-2">
    <label>Línea recibida <select aria-label="Línea recibida" value={rowId} onChange={e=>setRowId(e.target.value)}><option value="">Seleccione</option>{lines.map(r=><option key={r.id+'|'+r.product} value={r.id+'|'+r.product}>{r.supplier} · {r.product} · {r.route}</option>)}</select></label>
    <label>Destino <select aria-label="Almacén de destino" value={destination} onChange={e=>setDestination(e.target.value as Destination)}><option value="temporal">Temporal</option><option value="fijo">Fijo</option></select></label>
    <label>Jaba <select aria-label="Jaba de recepción" value={type} onChange={e=>setType(e.target.value)}><option value="">Seleccione</option>{selectableCrateTypes.map(x=><option key={x.code} value={x.code}>{x.code} · {x.tareKg} kg</option>)}</select></label>
    <label>Jabas <input aria-label="Jabas recibidas" className={field} inputMode="numeric" value={crates} onChange={e=>setCrates(e.target.value)}/></label>
    <label>Aves <input aria-label="Aves recibidas" className={field} inputMode="numeric" value={birds} onChange={e=>setBirds(e.target.value)}/></label>
    <label>Bruto kg <input aria-label="Peso bruto recibido" className={field} inputMode="decimal" value={gross} onChange={e=>setGross(e.target.value)}/></label>
    <label>Aves muertas <input aria-label="Aves muertas" className={field} inputMode="numeric" value={dead} onChange={e=>setDead(e.target.value)}/></label>
    <label>Kg muertas <input aria-label="Peso de aves muertas" className={field} inputMode="decimal" value={deadKg} onChange={e=>setDeadKg(e.target.value)}/></label>
    <button type="button" className={button} onClick={register}>Registrar recepción</button>
   </div>
  </>}
  {records.receptions.length>0&&<details><summary className="cursor-pointer font-semibold">Pesadas de recepción · {activeReceptions(records).length} vigente(s) · {records.receptionAnnulments.length} anulada(s)</summary><ul>{records.receptions.map(r=>{const gone=records.receptionAnnulments.find(a=>a.captureId===r.id);return <li key={r.id} className="mt-1 flex flex-wrap items-center gap-2"><span className={gone?'line-through':''}>{r.supplier} · {r.product} · {r.route} → {warehouseName(r.destination)} · {r.crates} jabas {r.crateType} · {r.birds} aves · neto {r.net.toFixed(2)} kg</span>{gone?<strong className="rounded bg-amber-200 px-1">ANULADA · {gone.reason}</strong>:closed.has(r.routeId)?<span className="text-xs">Recepción cerrada: anularla requiere Supervisor Logístico.</span>:voiding===r.id?<><label>Motivo <input aria-label="Motivo de anulación de recepción" className="rounded border p-1" maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/></label><button type="button" className={button} onClick={()=>annul(r.id)}>Confirmar anulación de recepción</button></>:<button type="button" className={button} onClick={()=>{setVoiding(r.id);setReason('');}}>Anular recepción</button>}</li>;})}</ul></details>}
  {routes.length>0&&<div aria-label="Cierre de recepción por ruta"><h4 className="font-semibold">Merma de traslado T1 (recibido en planta − guía)</h4>{routes.map(([routeId,route])=>{const done=records.receptionClosures.find(c=>c.routeId===routeId);return done?<p key={routeId}>{route} · guía {done.guideKg.toFixed(2)} kg · recibido {done.receivedKg.toFixed(2)} kg · merma {signed(done.guideKg,done.receivedKg)}{done.receivedKg>done.guideKg&&<strong className="ml-1 rounded bg-amber-200 px-1">ANORMAL: llegó más peso que el de la guía</strong>}{Math.abs(receivedKgByRoute(records,cross,routeId)-done.receivedKg)>0.01&&<strong className="ml-1 rounded bg-amber-200 px-1">Pesadas posteriores al cierre: ahora suman {receivedKgByRoute(records,cross,routeId).toFixed(2)} kg; la merma cerrada no cambia</strong>}</p>:<p key={routeId} className="flex flex-wrap items-center gap-2">{route} · recibido {receivedKgByRoute(records,cross,routeId).toFixed(2)} kg<label>Kg según guía <input aria-label={'Kg de guía de '+route} className={field} inputMode="decimal" value={guide[routeId]??''} onChange={e=>setGuide(current=>({...current,[routeId]:e.target.value}))}/></label><button type="button" className={button} onClick={()=>close(routeId,route)}>Cerrar recepción de {route}</button></p>;})}</div>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}

export function EvaluationStock({records,onChange,sources=[]}:{records:OperationRecords;onChange:(next:OperationRecords)=>void;sources?:readonly {supplier:string;product:string}[]}){
 const [initial,setInitial]=useState({destination:'fijo',source:'',crates:'',birds:'',kilos:''});
 const [key,setKey]=useState(''),[crates,setCrates]=useState(''),[birds,setBirds]=useState(''),[kilos,setKilos]=useState(''),[notice,setNotice]=useState('');
 const lines=stockLines(records),id=(l:{destination:string;supplier:string;product:string})=>[l.destination,l.supplier,l.product].join(' | ');
 function register(){
  const line=lines.find(l=>id(l)===key),n=whole(crates),units=whole(birds),weight=decimal(kilos);
  if(!line||n===null||units===null||weight===null){setNotice('Seleccione la existencia e indique jabas, aves y kilos contados (pueden ser 0).');return;}
  onChange({...records,stockCounts:[...records.stockCounts,{id:crypto.randomUUID(),destination:line.destination,supplier:line.supplier,product:line.product,kg:weight,birds:units,crates:n,at:new Date().toISOString()}]});
  setCrates('');setBirds('');setKilos('');setNotice('Conteo registrado. La diferencia queda como merma de almacén.');
 }
 // Conteo inicial de una existencia que aun no tiene registros: proveedor y producto salen de las rutas T1 visibles.
 const options=[...new Map(sources.map(s=>[s.supplier+' | '+s.product,s])).entries()];
 function registerInitial(){
  const source=options.find(([label])=>label===initial.source)?.[1],n=whole(initial.crates),units=whole(initial.birds),weight=decimal(initial.kilos),destination=initial.destination==='temporal'?'temporal' as const:'fijo' as const;
  if(!source||n===null||units===null||weight===null){setNotice('Seleccione proveedor y producto e indique jabas, aves y kilos contados (pueden ser 0).');return;}
  if(lines.some(l=>id(l)===id({destination,supplier:source.supplier,product:source.product}))){setNotice('Esa existencia ya tiene registros: use el conteo de existencia contada.');return;}
  onChange({...records,stockCounts:[...records.stockCounts,{id:crypto.randomUUID(),destination,supplier:source.supplier,product:source.product,kg:weight,birds:units,crates:n,at:new Date().toISOString()}]});
  setInitial({destination:initial.destination,source:'',crates:'',birds:'',kilos:''});setNotice('Conteo inicial registrado.');
 }
 function transferAll(line:{supplier:string;product:string;crates:number;birds:number;kg:number}){
  onChange({...records,transfers:[...records.transfers,{id:crypto.randomUUID(),supplier:line.supplier,product:line.product,crates:line.crates,birds:line.birds,kg:Number(line.kg.toFixed(3)),at:new Date().toISOString()}]});
  setNotice('Existencia temporal transferida al almacén Fijo.');
 }
 return <section aria-label="Stock de evaluación" className="space-y-2 rounded border border-cyan-700 bg-white p-2 text-sm text-zinc-950">
  <h3 className="font-bold">Stock de la sesión de evaluación</h3>
  <p>Se calcula sumando recepciones, devoluciones ingresadas y conteos de esta sesión. No incluye existencias anteriores ni salidas desde almacén, y no es el inventario productivo.</p>
  {lines.length===0?<p>Sin registros que generen stock en esta sesión.</p>:<table className="w-full text-left"><thead><tr><th>Almacén</th><th>Proveedor</th><th>Producto</th><th>Jabas</th><th>Aves</th><th>Kg</th><th>Merma de almacén</th></tr></thead><tbody>{lines.map(l=><tr key={id(l)}><td>{warehouseName(l.destination)}{l.destination==='temporal'&&(l.crates>0&&l.kg>0?<button type="button" className={button+' ml-1'} onClick={()=>transferAll(l)}>Transferir a Fijo</button>:l.crates===0?' · cerrado':'')}</td><td>{l.supplier}</td><td>{l.product}</td><td>{l.crates}</td><td>{l.birds}</td><td>{l.kg.toFixed(2)}</td><td>{l.shrinkKg===null?'sin conteo':(l.shrinkKg>0?'+':'')+l.shrinkKg.toFixed(2)+' kg'}{l.shrinkKg!==null&&l.shrinkKg>0&&' · anormal'}</td></tr>)}</tbody></table>}
  {lines.length>0&&<div className="flex flex-wrap items-end gap-2"><label>Existencia contada <select aria-label="Existencia contada" value={key} onChange={e=>setKey(e.target.value)}><option value="">Seleccione</option>{lines.map(l=><option key={id(l)} value={id(l)}>{warehouseName(l.destination)} · {l.supplier} · {l.product}</option>)}</select></label><label>Jabas <input aria-label="Jabas contadas" className={field} inputMode="numeric" value={crates} onChange={e=>setCrates(e.target.value)}/></label><label>Aves <input aria-label="Aves contadas" className={field} inputMode="numeric" value={birds} onChange={e=>setBirds(e.target.value)}/></label><label>Kg <input aria-label="Kilos contados" className={field} inputMode="decimal" value={kilos} onChange={e=>setKilos(e.target.value)}/></label><button type="button" className={button} onClick={register}>Registrar conteo</button></div>}
  {options.length>0&&<details><summary className="min-h-10 cursor-pointer font-semibold">Conteo inicial de una existencia sin registros</summary><div className="flex flex-wrap items-end gap-2"><label>Almacén <select aria-label="Almacén del conteo inicial" value={initial.destination} onChange={e=>setInitial({...initial,destination:e.target.value})}><option value="fijo">Fijo</option><option value="temporal">Temporal</option></select></label><label>Proveedor y producto <select aria-label="Existencia inicial" value={initial.source} onChange={e=>setInitial({...initial,source:e.target.value})}><option value="">Seleccione</option>{options.map(([label])=><option key={label} value={label}>{label}</option>)}</select></label><label>Jabas <input aria-label="Jabas iniciales" className={field} inputMode="numeric" value={initial.crates} onChange={e=>setInitial({...initial,crates:e.target.value})}/></label><label>Aves <input aria-label="Aves iniciales" className={field} inputMode="numeric" value={initial.birds} onChange={e=>setInitial({...initial,birds:e.target.value})}/></label><label>Kg <input aria-label="Kilos iniciales" className={field} inputMode="decimal" value={initial.kilos} onChange={e=>setInitial({...initial,kilos:e.target.value})}/></label><button type="button" className={button} onClick={registerInitial}>Registrar conteo inicial</button></div></details>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}

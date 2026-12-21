import {useState} from 'react';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import {findWarehouseT2QaCrateType} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import {TruckSheetPanel,type TruckSheetContext} from './TruckDispatchSheet';
import type {DriverGate} from './t2Identity';
import {mobileBalance,returnableCrates,type Destination,type OperationRecords,type ReturnRecord} from './operationRecords';

const noneAnnulled:ReadonlySet<string>=new Set();
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
const field='w-24 rounded border p-1';
const whole=(v:string)=>/^\d{1,7}$/.test(v.trim())?Number(v):null;
const decimal=(v:string)=>/^\d{1,7}(\.\d{1,3})?$/.test(v.trim().replace(',','.'))?Number(v.trim().replace(',','.')):null;
export type Supply={supplier:string;product:string};

/** Closing a load blocks its weighings and yields the provisional load sheet (guide P43). Confirming it needs the supervisor. */
export function LoadClosurePanel({day,trailers,captures,pending,supplyOf,records,onChange,sheet,driverGate}:{driverGate?:DriverGate;sheet?:TruckSheetContext;day:string;trailers:readonly string[];captures:readonly EvaluationCapture[];pending:(trailer:string)=>number;supplyOf:(capture:EvaluationCapture)=>Supply;records:OperationRecords;onChange:(next:OperationRecords)=>void}){
 const [asking,setAsking]=useState(''),[target,setTarget]=useState(''),[crates,setCrates]=useState(''),[birds,setBirds]=useState(''),[gross,setGross]=useState(''),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 const [move,setMove]=useState<{id:string;kind:'relocate'|'plant'}|null>(null),[customer,setCustomer]=useState(''),[outCrates,setOutCrates]=useState(''),[outBirds,setOutBirds]=useState(''),[outGross,setOutGross]=useState(''),[warehouse,setWarehouse]=useState<Destination>('fijo');
 if(!captures.length&&!records.loadClosures.length)return null;
 const closed=new Map(records.loadClosures.map(l=>[l.trailer,l]));
 const delivered=captures.filter(c=>records.loadClosures.some(l=>l.captureIds.includes(c.id)));
 function close(trailer:string,items:readonly EvaluationCapture[]){
  if(driverGate&&!driverGate.selected[trailer]){setNotice('Seleccione el chofer T2: es obligatorio para el cierre definitivo de la carga.');return;}
  const code='CARGA-'+day.replaceAll('-','')+'-'+String(records.loadClosures.length+1).padStart(2,'0');
  onChange({...records,loadClosures:[...records.loadClosures,{code,trailer,captureIds:items.map(c=>c.id),at:new Date().toISOString()}]});
  setAsking('');setNotice('Carga '+code+' cerrada. Guarde la evaluación para conservarla.');
 }
 function giveBack(){
  const capture=delivered.find(c=>c.id===target),n=whole(crates),units=whole(birds),weight=decimal(gross);
  if(!capture||!n||!units||weight===null||!reason.trim()){setNotice('Indique la pesada entregada, jabas, aves, peso bruto y motivo de la devolución.');return;}
  const free=returnableCrates(records,capture.id,capture.crates),tare=findWarehouseT2QaCrateType(capture.crate)?.tareKg??capture.tarePerCrate;
  if(n>free){setNotice('Solo quedan '+free+' jabas por devolver de esa pesada.');return;}
  if(weight<=n*tare){setNotice('El peso bruto debe ser mayor que la tara ('+(n*tare).toFixed(2)+' kg).');return;}
  const supply=supplyOf(capture);
  onChange({...records,returns:[...records.returns,{id:crypto.randomUUID(),captureId:capture.id,customer:capture.customer?.trim()||capture.assignmentLabel,...supply,crates:n,crateType:capture.crate,birds:units,tarePerCrate:tare,gross:weight,net:Number((weight-n*tare).toFixed(3)),reason:reason.trim(),at:new Date().toISOString()}]});
  setCrates('');setBirds('');setGross('');setReason('');setNotice('Devolución registrada con su propia pesada; queda en el camión.');
 }
 function settle(r:ReturnRecord){
  if(!move)return;
  const left=mobileBalance(records,r),weight=decimal(outGross),n=move.kind==='plant'?left.crates:whole(outCrates),units=move.kind==='plant'?left.birds:whole(outBirds);
  if(!n||units===null||weight===null||move.kind==='relocate'&&!customer.trim()){setNotice(move.kind==='plant'?'Indique el peso bruto recibido en planta.':'Indique cliente, jabas, aves y peso bruto de la recolocación.');return;}
  if(n>left.crates||units>left.birds){setNotice('El saldo en el camión es '+left.crates+' jabas y '+left.birds+' aves.');return;}
  if(weight<=n*r.tarePerCrate){setNotice('El peso bruto debe ser mayor que la tara ('+(n*r.tarePerCrate).toFixed(2)+' kg).');return;}
  const net=Number((weight-n*r.tarePerCrate).toFixed(3)),at=new Date().toISOString();
  onChange(move.kind==='plant'?{...records,returnArrivals:[...records.returnArrivals,{returnId:r.id,at,destination:warehouse,gross:weight,net,crates:n,...(units?{birds:units}:{})}]}
   :{...records,relocations:[...records.relocations,{id:crypto.randomUUID(),returnId:r.id,customer:customer.trim(),crates:n,birds:units,gross:weight,net,at}]});
  setMove(null);setCustomer('');setOutCrates('');setOutBirds('');setOutGross('');setNotice(move.kind==='plant'?'Retorno pesado e ingresado a almacén; sale del saldo del camión.':'Recolocación registrada desde el saldo del camión.');
 }
 return <details aria-label="Cierre de carga y devoluciones" className="rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <summary className="cursor-pointer font-semibold">Cierre de carga y devoluciones · {records.loadClosures.length} carga(s) cerrada(s) · {records.returns.length} devolución(es)</summary>
  {trailers.filter(t=>!closed.has(t)).map(t=>{const items=captures.filter(c=>c.trailer===t);if(!items.length)return null;const left=pending(t);return <p key={t} className="mt-2 flex flex-wrap items-center gap-2"><b>{t}</b> · {items.length} pesada(s){left>0&&<span className="rounded bg-amber-200 px-1">quedan {left} jabas sin pesar</span>}{driverGate&&<label className="flex items-center gap-1">Chofer T2 <select aria-label={'Chofer de '+t} value={driverGate.selected[t]??''} onChange={e=>driverGate.onSelect(t,e.target.value)}><option value="">{driverGate.drivers.length?'Seleccione':'Sin choferes T2 disponibles'}</option>{driverGate.drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}{driverGate&&!driverGate.selected[t]&&<span data-f2-driver-required className="rounded bg-amber-200 px-1">Chofer obligatorio para el cierre definitivo</span>}{asking===t?<><span>Al cerrar no se podrán agregar ni anular pesadas de este camión.</span><button type="button" className={button} disabled={!!driverGate&&!driverGate.selected[t]} onClick={()=>close(t,items)}>Confirmar cierre de {t}</button><button type="button" className={button} onClick={()=>setAsking('')}>Cancelar</button></>:<button type="button" className={button} disabled={!!driverGate&&!driverGate.selected[t]} onClick={()=>setAsking(t)}>Cerrar carga de {t}</button>}</p>;})}
  {records.loadClosures.map(load=>{const items=captures.filter(c=>load.captureIds.includes(c.id));return <article key={load.code} aria-label={'Hoja de carga '+load.code} className="mt-2 rounded border border-zinc-400 bg-zinc-50 p-2"><b>Hoja de carga provisional {load.code} · {load.trailer} · cerrada {load.at}</b><ul>{items.map(c=><li key={c.id}>{c.customer??'Cliente no disponible'} · {c.assignmentLabel} · {c.originLabel??'sin origen'} · {c.crates} jabas {c.crate} · bruto {c.gross.toFixed(2)} · tara {(c.tarePerCrate*c.crates).toFixed(2)} · neto {c.net.toFixed(2)} kg</li>)}</ul><p>Total {items.reduce((n,c)=>n+c.crates,0)} jabas · neto {items.reduce((n,c)=>n+c.net,0).toFixed(2)} kg · pendiente de confirmación por el Supervisor Logístico.</p></article>;})}
  {sheet&&trailers.filter(t=>captures.some(c=>c.trailer===t)).map(t=><p key={'sheet-'+t} className="mt-2" data-f2-truck-sheet-entry={t}><TruckSheetPanel day={day} trailer={t} captures={captures} annulled={noneAnnulled} load={closed.get(t)} returns={records.returns} context={sheet}/></p>)}
  {delivered.length>0&&<div className="mt-2 flex flex-wrap items-end gap-2"><label>Pesada entregada <select aria-label="Pesada entregada" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Seleccione</option>{delivered.map(c=><option key={c.id} value={c.id}>{c.customer??'Cliente no disponible'} · {c.assignmentLabel} · quedan {returnableCrates(records,c.id,c.crates)} de {c.crates} jabas</option>)}</select></label><label>Jabas <input aria-label="Jabas devueltas" className={field} inputMode="numeric" value={crates} onChange={e=>setCrates(e.target.value)}/></label><label>Aves <input aria-label="Aves devueltas" className={field} inputMode="numeric" value={birds} onChange={e=>setBirds(e.target.value)}/></label><label>Bruto kg <input aria-label="Peso bruto devuelto" className={field} inputMode="decimal" value={gross} onChange={e=>setGross(e.target.value)}/></label><label>Motivo <input aria-label="Motivo de la devolución" className="rounded border p-1" maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/></label><button type="button" className={button} onClick={giveBack}>Registrar devolución</button></div>}
  {records.returns.length>0&&<ul aria-label="Devoluciones">{records.returns.map(r=>{const arrival=records.returnArrivals.find(a=>a.returnId===r.id),placed=records.relocations.filter(x=>x.returnId===r.id),left=mobileBalance(records,r),open=move?.id===r.id?move:null;return <li key={r.id} className="mt-1 flex flex-wrap items-center gap-2"><span>{r.customer} · {r.product} · {r.crates} jabas · {r.birds} aves · neto {r.net.toFixed(2)} kg · {r.reason}</span>{placed.map(x=><span key={x.id}>Recolocación → {x.customer}: {x.crates} jabas · neto {x.net.toFixed(2)} kg</span>)}{arrival?<strong>Ingresada a almacén {arrival.destination==='temporal'?'Temporal':'Fijo'}</strong>:left.crates>0?<><strong>En el camión (MÓVIL): {left.crates} jabas · {left.birds} aves</strong><button type="button" className={button} onClick={()=>setMove({id:r.id,kind:'relocate'})}>Recolocar</button><button type="button" className={button} onClick={()=>setMove({id:r.id,kind:'plant'})}>Retornar a planta</button></>:<strong>Recolocada por completo</strong>}{open&&left.crates>0&&<span className="flex flex-wrap items-end gap-2">{open.kind==='relocate'?<><label>Cliente <input aria-label="Cliente de recolocación" className="rounded border p-1" maxLength={200} value={customer} onChange={e=>setCustomer(e.target.value)}/></label><label>Jabas <input aria-label="Jabas recolocadas" className={field} inputMode="numeric" value={outCrates} onChange={e=>setOutCrates(e.target.value)}/></label><label>Aves <input aria-label="Aves recolocadas" className={field} inputMode="numeric" value={outBirds} onChange={e=>setOutBirds(e.target.value)}/></label></>:<label>Almacén <select aria-label="Almacén de retorno" value={warehouse} onChange={e=>setWarehouse(e.target.value as Destination)}><option value="fijo">Fijo</option><option value="temporal">Temporal</option></select></label>}<label>Bruto kg <input aria-label="Peso bruto del movimiento" className={field} inputMode="decimal" value={outGross} onChange={e=>setOutGross(e.target.value)}/></label><button type="button" className={button} onClick={()=>settle(r)}>{open.kind==='plant'?'Ingresar a almacén':'Registrar recolocación'}</button></span>}</li>;})}</ul>}
  {notice&&<p role="status">{notice}</p>}
 </details>;
}

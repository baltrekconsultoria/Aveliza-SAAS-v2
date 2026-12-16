import {useState} from 'react';
import {supabase} from '../lib/supabase';
import {inventoryAsOf,mobileAsOf,operatingDay,type InventoryLine} from './inventoryBalance';
import {parseOperations,type OperationRecords} from './operationRecords';

const field='min-h-10 rounded border p-1',button='min-h-10 rounded border border-cyan-800 bg-white px-3 py-1 font-semibold text-cyan-950 disabled:opacity-50';
/** Read only: saved evaluation sessions of the authorized days plus what is on screen. It saves and moves nothing. */
export function InventoryHistory({records}:{records:OperationRecords}){
 const [until,setUntil]=useState(()=>operatingDay(new Date().toISOString())!),[cut,setCut]=useState(()=>globalThis.localStorage?.getItem('aveliza:corte')??'00:00');
 const [result,setResult]=useState<{mobile:ReturnType<typeof mobileAsOf>;lines:InventoryLine[];days:number;until:string;cut:string}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function read(){
  const [hours,minutes]=cut.split(':').map(Number);
  if(!until||!Number.isInteger(hours)||!Number.isInteger(minutes)){setNotice('Indique la fecha y la hora de corte.');return;}
  setBusy(true);setNotice('');setResult(null);
  try{
   const days=await supabase.rpc('f2_eval_days' as never);
   if(days.error||!Array.isArray(days.data))throw new Error('days');
   const sessions:OperationRecords[]=[records];
   for(const day of days.data as string[]){
    const reply=await supabase.rpc('f2_eval_session_load' as never,{p_day:day} as never);
    const data=reply.data as {payload?:Record<string,unknown>|null}|null;
    if(reply.error||!data)throw new Error('load');
    if(!data.payload)continue;
    const parsed=parseOperations(data.payload);if(!parsed)throw new Error('shape');
    sessions.push(parsed);
   }
   globalThis.localStorage?.setItem('aveliza:corte',cut);
   setResult({mobile:mobileAsOf(sessions,until,hours*60+minutes),lines:inventoryAsOf(sessions,until,hours*60+minutes),days:(days.data as string[]).length,until,cut});
  }catch{setNotice('No se pudo leer todas las jornadas autorizadas; no se muestra un saldo parcial.');}
  finally{setBusy(false);}
 }
 return <section aria-label="Saldos entre jornadas" className="space-y-2 rounded border border-cyan-700 bg-white p-2 text-sm text-zinc-950">
  <h3 className="font-bold">Saldos entre jornadas · evaluación</h3>
  <p>Suma las sesiones guardadas de sus jornadas autorizadas y lo que está en pantalla. No es el inventario productivo.</p>
  <div className="flex flex-wrap items-end gap-2"><label>Hasta la fecha <input aria-label="Fecha del saldo" type="date" className={field} value={until} onChange={e=>setUntil(e.target.value)}/></label><label>Hora de corte <input aria-label="Hora de corte" type="time" className={field} value={cut} onChange={e=>setCut(e.target.value)}/></label><button type="button" className={button} disabled={busy} onClick={()=>void read()}>Calcular saldos</button></div>
  {notice&&<p role="alert">{notice}</p>}
  {result&&<><p role="status">Saldo al {result.until}, corte {result.cut} · {result.days} jornada(s) consultada(s).</p>{result.lines.length===0?<p>Sin registros de stock hasta esa fecha. El stock inicial es desconocido, no cero.</p>:<div className="overflow-x-auto"><table className="w-full text-left align-top [&_td]:p-1 [&_th]:p-1"><thead><tr><th>Almacén</th><th>Proveedor</th><th>Producto</th><th>Jabas</th><th>Aves</th><th>Kg</th><th>Lotes ingresados</th></tr></thead><tbody>{result.lines.map(line=><tr key={line.destination+line.supplier+line.product}><td>{line.destination==='temporal'?'Temporal':'Fijo'}{!line.anchored&&<strong className="ml-1 rounded bg-amber-200 px-1">Sin conteo: movimiento neto</strong>}</td><td>{line.supplier}</td><td>{line.product}</td><td>{line.crates}</td><td>{line.birds}</td><td>{line.kg.toFixed(2)}</td><td>{[...line.lots].sort((a,b)=>a.day.localeCompare(b.day)).map((lot,index)=><div key={index}>{lot.day} · {lot.crates} jabas · {lot.kg.toFixed(2)} kg</div>)}</td></tr>)}</tbody></table></div>}{result.mobile.length>0&&<div><h4 className="font-semibold">En camión (almacén móvil)</h4>{result.mobile.map(m=><p key={m.id}>{m.supplier} · {m.product} · {m.crates} jabas · {m.net.toFixed(2)} kg · de {m.customer}</p>)}</div>}</>}
 </section>;
}

import {useEffect,useRef,useState} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {originLabel,type PlanOrigin} from './planOrigins';
import {linkOrigin} from './originLink';

type Plan={id:string;crates:number;male:number|null;female:number|null};
type Props={actor:string;day:string;plan:Plan;origins:readonly PlanOrigin[];allOrigins:readonly PlanOrigin[];plans:readonly Plan[];rows:readonly PurchaseRow[];locked:boolean;onChange:(next:PlanOrigin[])=>void};
const small='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950 disabled:opacity-50';
const toInt=(v:string)=>v.trim()===''?null:/^\d+$/.test(v.trim())?Number(v):NaN;

/** Manual, evaluation-only link between an assignment and T1 route lines. Bambúes destination is verified per route. */
export function PlanOriginsEditor({actor,day,plan,origins,allOrigins,plans,rows,locked,onChange}:Props){
 const [rowId,setRowId]=useState(''),[crates,setCrates]=useState(''),[male,setMale]=useState(''),[female,setFemale]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();},[actor,day,plan.id]);
 const candidates=rows.filter(r=>!!r.routeId&&r.crates!==null&&(r.crates??0)>0);
 const assigned=origins.reduce((n,o)=>n+o.crates,0);
 async function add(){
  setNotice('');
  const row=candidates.find(r=>r.id+'|'+r.product===rowId);if(!row||!row.routeId){setNotice('Seleccione una línea de ruta.');return;}
  const n=toInt(crates),m=toInt(male),h=toInt(female);
  if(n===null||Number.isNaN(n)||n<1||Number.isNaN(m as number)||Number.isNaN(h as number)){setNotice('Indique jabas (entero ≥ 1); M y H opcionales, enteros ≥ 0.');return;}
  pending.current?.abort();const abort=new AbortController();pending.current=abort;setBusy(true);
  const result=await linkOrigin({actor,day,plan,row,crates:n,male:m,female:h,plans,origins:allOrigins,rows,signal:abort.signal});
  if(abort.signal.aborted||pending.current!==abort)return;
  setBusy(false);
  if('problem' in result){setNotice(result.problem);return;}
  onChange([...origins,result.origin]);setRowId('');setCrates('');setMale('');setFemale('');setNotice('Origen agregado (evaluación).');
 }
 return <section aria-label="Orígenes de la asignación" className="rounded border border-cyan-700 bg-cyan-50 p-2 text-sm text-zinc-950">
  <p className="font-bold">Orígenes · {assigned}/{plan.crates} jabas</p>
  <p>Vínculo manual de evaluación con líneas de ruta T1 de destino Bambúes; no acredita recepción, stock ni disponibilidad.</p>
  {origins.length===0?<p>Sin orígenes: las pesadas se registrarán sin origen.</p>:<ul>{origins.map(o=><li key={o.id} className="mt-1 flex flex-wrap items-center gap-2"><span>{originLabel(o)} · {o.crates} jabas · M {o.male??'sin informar'} · H {o.female??'sin informar'}</span><button type="button" className={small} disabled={locked||busy} onClick={()=>onChange(origins.filter(x=>x.id!==o.id))}>Quitar</button></li>)}</ul>}
  {locked?<p>Esta asignación tiene pesadas simuladas; sus orígenes no pueden retirarse ni agregarse.</p>:candidates.length===0?<p>No hay líneas de ruta con jabas cargadas. Abra “Compras y rutas T1” para consultarlas.</p>:<div className="mt-1 flex flex-wrap items-end gap-2">
   <label>Línea de ruta <select aria-label="Línea de ruta de origen" value={rowId} onChange={e=>setRowId(e.target.value)}><option value="">Seleccione</option>{candidates.map(r=><option key={r.id+'|'+r.product} value={r.id+'|'+r.product}>{r.supplier} · {r.product} · {r.route} · {r.crates} jabas</option>)}</select></label>
   <label>Jabas <input aria-label="Jabas del origen" className="w-16" inputMode="numeric" value={crates} onChange={e=>setCrates(e.target.value)}/></label>
   <label>M <input aria-label="Machos del origen" className="w-14" inputMode="numeric" value={male} onChange={e=>setMale(e.target.value)}/></label>
   <label>H <input aria-label="Hembras del origen" className="w-14" inputMode="numeric" value={female} onChange={e=>setFemale(e.target.value)}/></label>
   <button type="button" className={small} disabled={busy} onClick={()=>void add()}>{busy?'Verificando destino…':'Verificar destino y agregar'}</button>
  </div>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}

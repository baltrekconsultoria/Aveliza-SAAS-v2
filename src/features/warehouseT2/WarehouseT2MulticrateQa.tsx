import { useState } from 'react';
import { add, diagnostics, edit, recordsFor, remove, total, type Registro, type State } from './warehouseT2MulticrateQaModel';

const initial: State = { ingresos:[{id:'viaje-qa-1',label:'Tractor QA · Viaje QA 1',provenance:'QA',validation:'pendiente'},{id:'viaje-qa-2',label:'Tractor QA · Viaje QA 2',provenance:'QA',validation:'pendiente'}],records:[
 {id:'a',ingresoId:'viaje-qa-1',type:'Tipo A',original:null,edited:null,unit:'jabas'},
 {id:'b',ingresoId:'viaje-qa-1',type:'Tipo B',original:null,edited:null,unit:'jabas'},
 {id:'a',ingresoId:'viaje-qa-2',type:'Tipo A',original:null,edited:null,unit:'jabas'}] };
type Revision={ version:number; replaces:number | null; reason:string; records:readonly Registro[] };
export function WarehouseT2MulticrateQa() {
 const [state,setState]=useState(initial); const [trip,setTrip]=useState('viaje-qa-1'); const [next,setNext]=useState(1);
 const [revisions,setRevisions]=useState<Record<string,Revision[]>>({}); const [reason,setReason]=useState(''); const [invalid,setInvalid]=useState(false); const [notice,setNotice]=useState('');
 const rows=recordsFor(state,trip), issues=diagnostics(state,trip), definitive=total(state,trip), history=revisions[trip] ?? [];
 const known=rows.reduce((n,r)=>n+(r.edited ?? 0),0); const knownSafe=Number.isSafeInteger(known);
 const update=(id:string,type:string|null,amount:number|null)=>{ const changed=edit(state,trip,id,type,amount); if(changed===state){setInvalid(true);setNotice('Ingrese un entero no negativo.');return;} setInvalid(false);setNotice('Cambios pendientes en memoria.');setState(changed); };
 const save=()=>{ if(invalid || !rows.length || issues.some(x=>x!=='Cantidad ausente') || !knownSafe){setNotice('Revise los tipos y cantidades.');return;} if(history.length && !reason.trim()){setNotice('Indique el motivo de la corrección.');return;} const previous=history.at(-1); const revision:Revision={version:(previous?.version ?? 0)+1,replaces:previous?.version ?? null,reason:previous?reason.trim():'Borrador inicial',records:rows.map(r=>({...r}))}; setRevisions(current=>({...current,[trip]:[...(current[trip] ?? []),revision]}));setReason('');setNotice('Borrador guardado en memoria; sin efecto en Balance.'); };
 return <section aria-label="Registro multijaba QA" className="space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
  <h3 className="font-bold">Registro multijaba — ensayo sintético</h3><p>Asigne tipos al tracto y viaje QA. Complete cantidades durante las pesadas y antes de cerrar recepción.</p>
  <label>Vehículo y viaje <select aria-label="Vehículo y viaje QA" className="rounded border bg-slate-900 px-2 py-1" value={trip} onChange={e=>{setTrip(e.target.value);setInvalid(false);setReason('');setNotice('')}}>{state.ingresos.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
  {rows.map(r=><div key={r.id} className="flex flex-wrap items-center gap-3 rounded border border-slate-700 p-3"><label>Tipo <select aria-label={`Tipo ${r.id}`} className="rounded bg-slate-900" value={r.type ?? ''} onChange={e=>update(r.id,e.target.value||null,r.edited)}><option value="">Seleccione</option>{['Tipo A','Tipo B','Tipo C','Tipo QA distinto'].map(t=><option key={t}>{t}</option>)}</select></label><label>Cantidad <input aria-label={`Cantidad ${r.id}`} className="w-24 rounded border bg-slate-900" type="number" min="0" step="1" value={r.edited ?? ''} onChange={e=>update(r.id,r.type,e.target.value===''?null:Number(e.target.value))}/></label><span>{r.edited===null?'Pendiente':r.edited===0?'Cero explícito':'Determinada'}</span><button type="button" className="rounded border px-2" onClick={()=>setState(s=>remove(s,trip,r.id))}>Retirar</button></div>)}
  <button type="button" className="rounded border px-3 py-2" onClick={()=>{setState(s=>add(s,{id:`nuevo-${next}`,ingresoId:trip,type:null,original:null,edited:null,unit:'jabas'}));setNext(n=>n+1)}}>Añadir tipo</button>
  <p>Total conocido: {knownSafe?known:'No acreditado'} jabas · Total definitivo: {definitive===null || invalid?'Pendiente':definitive}</p>
  {history.length>0 && <label>Motivo de corrección <input aria-label="Motivo de corrección" className="rounded border bg-slate-900" value={reason} onChange={e=>setReason(e.target.value)}/></label>}
  <button type="button" className="rounded border px-3 py-2" onClick={save}>Guardar borrador QA</button><p role="status">{notice}</p>
  {issues.length>0 && <ul>{issues.map(x=><li key={x}>{x}</li>)}</ul>}
  {history.length>0 && <details><summary>Historial de versiones QA</summary>{history.map(r=><p key={r.version}>Versión {r.version} · {r.replaces===null?'Inicial':`Reemplaza ${r.replaces}`} · {r.reason} · {r.records.map(x=>`${x.type}: ${x.edited ?? 'pendiente'}`).join(', ')}</p>)}</details>}
  <p>Cierre de ticket no cierra recepción. El Balance solo se actualizará al cerrar recepción mediante el contrato de Data, pendiente. Cero total, discrepancias y correcciones posteriores al cierre requieren acuerdo.</p>
  <button type="button" disabled className="rounded border px-3 py-2 opacity-50">Cerrar recepción — contrato pendiente</button>
 </section>;
}

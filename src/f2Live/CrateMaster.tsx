import {useState} from 'react';
import {PENDING_CRATE_CODES,type CrateType} from './crateCatalog';
import {saveCrateType,useCrateCatalog} from './crateCatalogServer';
import {WAREHOUSE_T2_QA_NO_CRATE_CODE} from '../features/warehouseT2/warehouseT2QaCrateTypes';

const button='min-h-11 rounded border border-cyan-800 bg-white px-3 text-sm font-semibold text-cyan-950 disabled:opacity-50';
const field='min-h-11 rounded border border-zinc-400 bg-white px-2 text-base';
type Input={id?:string;code:string;name:string;tareKg:number|null;active:boolean};

/** Tara escrita por la persona: vacía = pendiente de confirmar. */
function readTare(text:string):number|null|undefined{
 const value=text.trim().replace(',','.');
 if(!value)return null;
 return /^\d{1,2}(\.\d{1,3})?$/.test(value)&&Number(value)<=50?Number(value):undefined;
}
function Row({type,canEdit,busy,save}:{key?:string;type:CrateType;canEdit:boolean;busy:boolean;save:(input:Input)=>void}){
 const [name,setName]=useState(type.name),[tare,setTare]=useState(type.tareKg===null?'':String(type.tareKg)),[problem,setProblem]=useState('');
 const fixed=type.code===WAREHOUSE_T2_QA_NO_CRATE_CODE,editable=canEdit&&!fixed;
 function submit(active:boolean){
  const value=readTare(tare);
  if(value===undefined){setProblem('La tara va de 0 a 50 kg, con hasta 3 decimales.');return;}
  if(value===null&&active){setProblem('Sin tara confirmada no se puede activar.');return;}
  setProblem('');save({id:type.id,code:type.code,name:name.trim(),tareKg:value,active});
 }
 return <tr data-f2-crate={type.code} className={type.active?'':'bg-zinc-100'}>
  <th scope="row" className="border border-zinc-300 px-2 text-left">{type.code}</th>
  <td className="border border-zinc-300 p-1">{editable?<input aria-label={'Descripción de '+type.code} maxLength={80} className={field+' w-full'} value={name} onChange={e=>setName(e.target.value)}/>:type.name}</td>
  <td className="border border-zinc-300 p-1 text-right">{editable?<input aria-label={'Tara de '+type.code} inputMode="decimal" className={field+' w-24 text-right'} value={tare} onChange={e=>setTare(e.target.value)}/>:type.tareKg===null?'pendiente':type.tareKg}</td>
  <td className="border border-zinc-300 px-2">{type.tareKg===null?'Pendiente de tara':type.active?'Activa':'Inactiva'}</td>
  <td className="border border-zinc-300 p-1">{editable&&<div className="flex flex-wrap gap-1"><button type="button" className={button} disabled={busy} aria-label={'Guardar '+type.code} onClick={()=>submit(type.active)}>Guardar</button><button type="button" className={button} disabled={busy} aria-label={(type.active?'Desactivar ':'Activar ')+type.code} onClick={()=>submit(!type.active)}>{type.active?'Desactivar':'Activar'}</button></div>}{problem&&<p role="alert" className="text-red-800">{problem}</p>}</td>
 </tr>;
}
/** PES-F2 B5: maestro permanente. No elimina: desactiva. Las pesadas guardadas conservan su tara. */
export function CrateMaster({actor}:{actor:string}){
 const {catalog,refresh}=useCrateCatalog(actor,true);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [code,setCode]=useState(''),[name,setName]=useState(''),[tare,setTare]=useState('');
 const canEdit=catalog.source==='server'&&catalog.canEdit;
 async function save(input:Input){
  if(busy)return false;setBusy(true);setMessage('');
  const problem=await saveCrateType(input);setBusy(false);
  setMessage(problem??input.code+' guardada.');if(!problem)refresh();
  return !problem;
 }
 async function create(event:{preventDefault:()=>void}){
  event.preventDefault();
  const next=code.trim().toUpperCase(),value=readTare(tare);
  if(!/^[A-Z0-9]{1,6}$/.test(next)){setMessage('El código lleva de 1 a 6 letras o cifras.');return;}
  if(catalog.types.some(t=>t.code===next&&t.id)){setMessage('Ya existe una jaba con ese código.');return;}
  if(value===undefined){setMessage('La tara va de 0 a 50 kg, con hasta 3 decimales.');return;}
  if(await save({code:next,name:name.trim(),tareKg:value,active:value!==null})){setCode('');setName('');setTare('');}
 }
 return <section aria-label="Maestro de jabas" className="space-y-2 rounded border border-zinc-300 bg-white p-3 text-sm text-zinc-950">
  <h2 className="text-base font-bold">Maestro de jabas</h2>
  <p>Tara en kilogramos. Las jabas no se eliminan: se desactivan. Las pesadas ya guardadas conservan la tara con la que se registraron.</p>
  {catalog.error&&<p role="alert" className="font-semibold text-amber-800">{catalog.error}</p>}
  {canEdit&&<form className="flex flex-wrap items-end gap-2" onSubmit={e=>void create(e)}>
   <label>Código<input aria-label="Código de la jaba nueva" maxLength={6} className={field+' block w-28'} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></label>
   <label>Descripción<input aria-label="Descripción de la jaba nueva" maxLength={80} className={field+' block'} value={name} onChange={e=>setName(e.target.value)}/></label>
   <label>Tara kg (vacía = pendiente)<input aria-label="Tara de la jaba nueva" inputMode="decimal" className={field+' block w-28'} value={tare} onChange={e=>setTare(e.target.value)}/></label>
   <button className={button} disabled={busy}>Agregar jaba</button>
  </form>}
  <div className="overflow-x-auto"><table className="w-full border-collapse"><thead className="bg-zinc-100"><tr>{['Código','Descripción','Tara (kg)','Estado',''].map((h,i)=><th key={i} className="border border-zinc-300 px-2">{h}</th>)}</tr></thead>
   <tbody>{catalog.types.map(type=><Row key={type.code+'|'+(type.updatedAt??'')} type={type} canEdit={canEdit} busy={busy} save={input=>void save(input)}/>)}</tbody></table></div>
  <p>{PENDING_CRATE_CODES.join(' y ')} siguen pendientes de tara confirmada. SL se conserva solo como histórico y no equivale a JS.</p>
  <p role="status" className="font-semibold">{message}</p>
 </section>;
}

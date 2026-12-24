import {useEffect,useRef,useState} from 'react';
import {isOperationalDate} from './operationalDay';

type Props={day:string;unsaved:boolean;canSave:boolean;save:{busy:boolean;notice:string};unweighed:()=>boolean;onSave:()=>void;onSwitch:(day:string,discard:boolean)=>void};
const action='min-h-12 rounded border-2 px-4 font-bold disabled:opacity-40';

/** Cambiar de jornada sin salir de la aplicación. Lo guardado queda en el servidor; lo pendiente se guarda o se descarta a pedido. */
export function DayChanger({day,unsaved,canSave,save,unweighed,onSave,onSwitch}:Props){
 const [open,setOpen]=useState(false),[next,setNext]=useState(''),[saving,setSaving]=useState(false),[failed,setFailed]=useState(''),[weight,setWeight]=useState(false),started=useRef(false);
 const close=()=>{setOpen(false);setNext('');setSaving(false);setFailed('');};
 const go=(discard:boolean)=>{const chosen=next;close();onSwitch(chosen,discard);};
 useEffect(()=>{if(!saving)return;
  if(save.busy){started.current=true;return;}
  if(!unsaved){go(false);return;}
  if(started.current){setSaving(false);setFailed('No se guardó: sigue en la jornada actual. '+save.notice);}
 },[saving,save.busy,unsaved]);
 useEffect(()=>{close();},[day]);
 const ready=isOperationalDate(next)&&next!==day&&!saving;
 return <div data-f2-day-changer className="text-sm">
  <button type="button" className="min-h-9 rounded border border-slate-500 bg-white px-3 font-bold text-zinc-950" aria-expanded={open} onClick={()=>{if(open)return close();setWeight(unweighed());setOpen(true);}}>Cambiar jornada</button>
  {open&&<div role="group" aria-label="Cambiar de jornada" className="mt-1 flex flex-wrap items-center gap-2 rounded border-2 border-blue-700 bg-white p-2 text-zinc-950">
   <label className="font-semibold">Nueva jornada <input aria-label="Nueva jornada" type="date" className="min-h-12 rounded border border-slate-500 px-2 text-base" value={next} disabled={saving} onChange={e=>setNext(e.target.value)}/></label>
   {unsaved&&<p role="alert" className="w-full font-semibold text-amber-900">La jornada actual tiene cambios sin guardar.</p>}
   {weight&&<p role="alert" className="w-full font-semibold text-amber-900">Hay un peso capturado que no se agregó a ninguna lista: se descarta al cambiar.</p>}
   {unsaved?<>
     <button type="button" className={action+' border-emerald-800 bg-emerald-100'} disabled={!ready||!canSave} onClick={()=>{started.current=false;setFailed('');setSaving(true);onSave();}}>{saving?'Guardando…':'Guardar y cambiar'}</button>
     <button type="button" className={action+' border-red-700 bg-white text-red-800'} disabled={!ready} onClick={()=>go(true)}>Descartar y cambiar</button>
     {!canSave&&<p className="w-full">Para guardar, consulte primero la revisión en «Evaluación guardada».</p>}
    </>:<button type="button" className={action+' border-blue-700 bg-blue-700 text-white'} disabled={!ready} onClick={()=>go(false)}>Cambiar</button>}
   <button type="button" className={action+' border-slate-500 bg-white'} onClick={close}>Cancelar</button>
   {failed&&<p role="alert" className="w-full font-semibold text-red-800">{failed}</p>}
  </div>}
 </div>;
}

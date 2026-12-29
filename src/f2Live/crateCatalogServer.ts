/** Llamadas al servidor del maestro de jabas y del permiso de supervisión (PES-F2 B5 y B6). */
import {useCallback,useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {localCatalog,parseCatalog,type CrateCatalog} from './crateCatalog';

type Rpc=(name:string,args?:Record<string,unknown>)=>PromiseLike<{data:unknown;error:{message?:string}|null}>;
const rpc:Rpc=(name,args)=>(supabase.rpc as unknown as Rpc).call(supabase,name,args);
const reasons:Record<string,string>={CRATE_DENIED:'Su perfil no puede modificar el maestro de jabas.',CRATE_CODE:'El código lleva de 1 a 6 letras mayúsculas o cifras.',CRATE_DUPLICATE:'Ya existe una jaba con ese código.',
 CRATE_TARE:'La tara va de 0 a 50 kg, con hasta 3 decimales.',CRATE_NAME:'La descripción admite hasta 80 caracteres.',CRATE_PENDING:'Sin tara confirmada no se puede activar.',CRATE_FIXED:'SE (sin jaba) no se modifica.'};
/** Alta (sin `id`) o modificación; devuelve el motivo si el servidor no lo admite. El código no cambia después del alta. */
export async function saveCrateType(input:{id?:string;code:string;name:string;tareKg:number|null;active:boolean}):Promise<string|null>{
 const {error}=await rpc('f2_eval_crate_type_save',{p_id:input.id??null,p_code:input.code,p_name:input.name,p_tare:input.tareKg,p_active:input.active});
 if(!error)return null;
 return Object.entries(reasons).find(([key])=>error.message?.includes(key))?.[1]??'No se pudo guardar en el maestro de jabas.';
}
export function useCrateCatalog(actor:string,enabled:boolean){
 const [catalog,setCatalog]=useState<CrateCatalog>(localCatalog),[turn,setTurn]=useState(0);
 useEffect(()=>{
  if(!enabled){setCatalog(localCatalog);return;}
  let live=true;
  void Promise.resolve(rpc('f2_eval_crate_types')).then(({data,error})=>{if(!live)return;const next=error?null:parseCatalog(data);setCatalog(next??{...localCatalog,error:'El maestro de jabas del servidor no está disponible: se usa el catálogo confirmado, sin edición.'});},
   ()=>{if(live)setCatalog({...localCatalog,error:'No se pudo consultar el maestro de jabas.'});});
  return()=>{live=false;};
 },[actor,enabled,turn]);
 return {catalog,refresh:useCallback(()=>setTurn(n=>n+1),[])};
}
/** Permiso efectivo de Supervisor Logístico en la jornada; el servidor lo vuelve a exigir al guardar. */
export function useCanSupervise(day:string,enabled:boolean){
 const [allowed,setAllowed]=useState('');
 useEffect(()=>{
  setAllowed('');if(!enabled||!day)return;
  let live=true;
  void Promise.resolve(rpc('f2_eval_can_supervise',{p_day:day})).then(({data,error})=>{if(live&&!error&&data===true)setAllowed(day);},()=>{});
  return()=>{live=false;};
 },[day,enabled]);
 return !!day&&allowed===day;
}

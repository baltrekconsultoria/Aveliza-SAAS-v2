/**
 * AVZ-INT-02 · borradores locales de los motivos de diferencia, antes del cierre definitivo.
 * Aislados por usuario, sede, jornada y camión; cada uno anota la revisión guardada en la que se escribió.
 * No se envían ni se consideran registro: solo se eliminan cuando el servidor confirma el cierre del camión.
 */
import {useCallback,useMemo,useState} from 'react';

export type ReasonDraft={revision:number|null;reasons:Record<string,string>};
const prefixOf=(actor:string,site:string,day:string)=>actor&&site&&day?`aveliza:des-draft:${actor}:${site}:${day}:`:'';
function read(prefix:string):Record<string,ReasonDraft>{
 const out:Record<string,ReasonDraft>={};
 if(!prefix)return out;
 try{
  for(let i=0;i<window.localStorage.length;i++){
   const key=window.localStorage.key(i);if(!key?.startsWith(prefix))continue;
   try{
    const d=JSON.parse(window.localStorage.getItem(key)??'') as ReasonDraft;
    if(d&&typeof d.reasons==='object'&&d.reasons&&Object.values(d.reasons).every(v=>typeof v==='string'))out[key.slice(prefix.length)]={revision:Number.isInteger(d.revision)?d.revision:null,reasons:d.reasons};
   }catch{/* un borrador ilegible no bloquea los demás */}
  }
 }catch{/* sin almacenamiento local los motivos solo viven en pantalla */}
 return out;
}
export function useReasonDrafts(actor:string,site:string,day:string){
 const prefix=prefixOf(actor,site,day),[version,setVersion]=useState(0);
 const drafts=useMemo(()=>read(prefix),[prefix,version]);
 const store=useCallback((truck:string,draft:ReasonDraft|null)=>{
  if(!prefix)return;
  try{if(draft)window.localStorage.setItem(prefix+truck,JSON.stringify(draft));else window.localStorage.removeItem(prefix+truck);}catch{/* sin almacenamiento local */}
  setVersion(n=>n+1);
 },[prefix]);
 return {drafts,store};
}

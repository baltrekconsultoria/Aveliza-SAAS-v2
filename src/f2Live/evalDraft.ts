/**
 * Copia del trabajo sin guardar de una jornada, para no perderlo ante un rechazo, un cierre de sesión o una recarga.
 * Vive en la pestaña (sessionStorage), bajo el usuario y la jornada; no guarda credenciales ni se envía sola.
 */
export type EvalDraft={base:number;at:number;payload:unknown};
const keyOf=(actor:string,day:string)=>`aveliza:eval-draft:${actor}:${day}`;
export function readDraft(actor:string,day:string):EvalDraft|null{
 try{const d=JSON.parse(sessionStorage.getItem(keyOf(actor,day))??'null') as EvalDraft|null;
  return d&&Number.isSafeInteger(d.base)&&Number.isFinite(d.at)&&d.payload&&typeof d.payload==='object'?d:null;}catch{return null;}
}
export function writeDraft(actor:string,day:string,draft:EvalDraft):void{try{sessionStorage.setItem(keyOf(actor,day),JSON.stringify(draft));}catch{/* sin espacio queda solo en pantalla */}}
export function removeDraft(actor:string,day:string):void{try{sessionStorage.removeItem(keyOf(actor,day));}catch{/* sin almacenamiento */}}

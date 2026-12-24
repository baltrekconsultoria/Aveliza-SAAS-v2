/**
 * Posición de cada asignación en las listas de pesada. Una vez puesta, no se corre sola cuando cambia otra lista.
 * Las pesadas pertenecen a la asignación, no a la posición: mover una lista no las reasigna.
 */
export type Slots=readonly (string|null)[];
export function fillSlots(previous:Slots,planIds:readonly string[],size:number):(string|null)[]{
 const used=new Set<string>(),known=new Set(planIds);
 const out=Array.from({length:size},(_,i)=>{const id=previous[i];if(!id||!known.has(id)||used.has(id))return null;used.add(id);return id;});
 const rest=planIds.filter(id=>!used.has(id));
 return out.map(id=>id??rest.shift()??null);
}
/** Pone la asignación en esa lista; si ya estaba en otra, las dos intercambian su lugar. */
export function placeInSlot(slots:Slots,slot:number,planId:string):(string|null)[]{
 const out=[...slots],from=out.indexOf(planId);
 if(from>=0)out[from]=out[slot]??null;
 out[slot]=planId;
 return out;
}
const keyOf=(scope:string)=>'f2.listas.'+scope;
/** Preferencia de pantalla (identificadores de asignación) para conservar el orden de las listas al recargar. */
export function readSlots(scope:string):Slots{
 try{const value:unknown=JSON.parse(globalThis.localStorage?.getItem(keyOf(scope))??'[]');return Array.isArray(value)?value.map(v=>typeof v==='string'?v:null):[];}catch{return [];}
}
export function writeSlots(scope:string,slots:Slots):void{try{globalThis.localStorage?.setItem(keyOf(scope),JSON.stringify(slots));}catch{/* sin almacenamiento el orden no se conserva */}}

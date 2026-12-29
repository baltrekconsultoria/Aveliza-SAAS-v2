/**
 * AVZ-EST-02 · lo mínimo que el teléfono recuerda para recuperar el trabajo: la jornada elegida y cuántos registros
 * quedan sin enviar en cada ruta. Todo va separado por usuario y solo se lee con la sesión ya iniciada; no guarda
 * credenciales, clientes ni cantidades.
 */
export interface QueuedRoute{day:string;routeId:string;pending:number;rejected:number}
const dayKey=(userId:string)=>'aveliza-f2-delivery-day::'+userId,queueKey=(userId:string)=>'aveliza-f2-delivery-queue::'+userId;
const read=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const write=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{/* sin almacenamiento: no se recuerda */}};

export const rememberedDay=(userId:string,fallback:string)=>{const day=read(dayKey(userId));return day&&/^\d{4}-\d{2}-\d{2}$/.test(day)?day:fallback;};
export const rememberDay=(userId:string,day:string)=>write(dayKey(userId),day);

export function queuedRoutes(userId:string):QueuedRoute[]{
 try{const list=JSON.parse(read(queueKey(userId))??'[]') as QueuedRoute[];return Array.isArray(list)?list:[];}catch{return [];}
}
export function rememberQueue(userId:string,entry:QueuedRoute){
 const rest=queuedRoutes(userId).filter(q=>q.day!==entry.day||q.routeId!==entry.routeId);
 write(queueKey(userId),JSON.stringify(entry.pending||entry.rejected?[...rest,entry]:rest));
}

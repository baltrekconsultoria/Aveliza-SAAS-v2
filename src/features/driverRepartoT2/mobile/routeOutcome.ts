import type {DriverRepartoT2QaProjection} from '../driverRepartoT2QaModel';
import type {MobileStore,RouteState,StoredOperation} from './types';

/** Resultado de parada sin entrega y finalización de la ruta, todo en el dispositivo; el envío es de `settleRoute`. */
type Result={ok:true;state:RouteState}|{ok:false;error:string};
const live=(ops:readonly StoredOperation[])=>ops.filter(o=>o.state!=='rejected');
export const unattendedOf=(state:RouteState,stopId:string)=>state.unattended.find(u=>u.stopId===stopId);
export const stopsWithoutResult=(projection:DriverRepartoT2QaProjection,ops:readonly StoredOperation[],state:RouteState)=>
 projection.route.stops.filter(s=>!state.unattended.some(u=>u.stopId===s.id&&u.state!=='rejected')&&!live(ops).some(o=>o.event.kind==='DELIVERY'&&o.event.stopId===s.id));

export async function markUnattended(store:MobileStore,projection:DriverRepartoT2QaProjection,stopId:string,reason:string,now:()=>Date=()=>new Date()):Promise<Result>{
 if(!reason.trim())return {ok:false,error:'Indique el motivo por el que no se atendió la parada.'};
 if(!projection.route.stops.some(s=>s.id===stopId))return {ok:false,error:'La parada no pertenece a la ruta.'};
 const ops=live(await store.list()),before=await store.route();
 const known=unattendedOf(before,stopId);
 if(known&&known.state!=='rejected')return {ok:true,state:before};
 if(before.finish)return {ok:false,error:'La ruta tiene una finalización registrada.'};
 if(ops.some(o=>o.event.kind==='DELIVERY'&&o.event.stopId===stopId))return {ok:false,error:'La parada ya tiene una atención registrada.'};
 if(ops.some(o=>o.event.kind==='RELOCATION'&&o.event.receiverCustomerId===stopId))return {ok:false,error:'La parada ya recibió una recolocación.'};
 const mark={stopId,reason:reason.trim(),requestId:crypto.randomUUID(),deviceTime:now().toISOString(),state:'pending' as const,receiptId:null,error:null};
 return {ok:true,state:await store.saveRoute(s=>s.unattended.some(u=>u.stopId===stopId&&u.state!=='rejected')?s:{...s,unattended:[...s.unattended.filter(u=>u.stopId!==stopId),mark]})};
}

/** Intención de finalizar: se conserva con su identidad de solicitud; no es un cierre hasta que el servidor lo confirme. */
export async function requestFinish(store:MobileStore,projection:DriverRepartoT2QaProjection,now:()=>Date=()=>new Date()):Promise<Result>{
 const ops=await store.list(),before=await store.route(),open=stopsWithoutResult(projection,ops,before);
 if(before.finish)return {ok:true,state:before};
 if(open.length)return {ok:false,error:open.length+' parada(s) sin resultado: registre la entrega o márquela como no atendida.'};
 if(ops.some(o=>o.state==='rejected')||before.unattended.some(u=>u.state==='rejected'))return {ok:false,error:'Hay registros rechazados sin resolver.'};
 const intent={requestId:crypto.randomUUID(),requestedAt:now().toISOString(),state:'pending' as const,problems:[],confirmedAt:null};
 return {ok:true,state:await store.saveRoute(s=>s.finish?s:{...s,finish:intent})};
}

/** Solo mientras el servidor no haya confirmado el cierre. */
export const resumeRoute=(store:MobileStore)=>store.saveRoute(s=>s.finish?.state==='pending'?{...s,finish:null}:s);

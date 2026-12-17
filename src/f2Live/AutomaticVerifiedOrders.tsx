import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {parseVerifiedOrder} from './VerifiedSalesCandidates';
import type {SalesOrder} from './SalesRead';
import {enabledDaysLabel,isCurrentEvaluationDay} from './authorizedDayScope';
import {createSelectiveOrderSupabasePort} from './selectiveOrderSupabasePort';
import {readSelectiveOrders} from './selectiveOrderTransport';

type Progress={phase:'idle'|'loading'|'done'|'cancelled'|'denied'|'error';total:number;checked:number;verified:number;rejected:number;errors:number;coverage:string};
// Se cargan todos los pedidos autorizados de la jornada; el listado admite como máximo 1000.
const ALL_AUTHORIZED=1000,PARALLEL_DETAILS=6;
const initial:Progress={phase:'idle',total:0,checked:0,verified:0,rejected:0,errors:0,coverage:''};
import {parseDateCandidates} from './dateCandidates';
export {parseDateCandidates} from './dateCandidates';

/** Session-only convenience reads; candidates are never treated as complete orders. */
export function AutomaticVerifiedOrders({actor,active,date,onOrder,onInvalidate,invalidation,accessEpoch}:{key?:string;actor:string;active:boolean;date:string;onOrder:(order:SalesOrder)=>void;onInvalidate:()=>void;invalidation:{current:number};accessEpoch:number}){
 const [progress,setProgress]=useState<Progress>(initial),[mode,setMode]=useState<'confirmed'|'presale'|'unknown'>('confirmed'),[attempt,setAttempt]=useState(0);
 const [pageCursor,setPageCursor]=useState<string|null>(null),[nextCursor,setNextCursor]=useState<string|null>(null),[hasMore,setHasMore]=useState(false),loadedIds=useRef(new Set<string>());
 const selectiveEnabled=import.meta.env.VITE_ENABLE_P07_SELECTIVE_READ==='true';
 const pendingAbort=useRef<AbortController|null>(null);
 const started=useRef(''),generation=useRef(0),callbacks=useRef({onOrder,onInvalidate});callbacks.current={onOrder,onInvalidate};
 useEffect(()=>{if(accessEpoch>0){generation.current++;loadedIds.current.clear();setNextCursor(null);setHasMore(false);setProgress(p=>({...p,phase:'denied'}));}},[accessEpoch]);
 useEffect(()=>()=>{generation.current++;},[]);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='INITIAL_SESSION')return;
  if(event==='SIGNED_OUT'||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous===true){generation.current++;loadedIds.current.clear();setNextCursor(null);setHasMore(false);setProgress(p=>({...p,phase:'denied'}));}
 });return()=>subscription.unsubscribe();},[actor]);
 useEffect(()=>{
  if(!active||accessEpoch>0||!isCurrentEvaluationDay(date))return;
  const key=`${actor}:${date}:${mode}:${attempt}:${pageCursor??'start'}`;if(started.current===key)return;started.current=key;
  let settled=false;const abort=new AbortController();pendingAbort.current=abort;
  const run=++generation.current,version=invalidation.current;
  const valid=()=>generation.current===run&&invalidation.current===version;
  const denied=()=>{if(!valid())return;generation.current++;loadedIds.current.clear();setNextCursor(null);setHasMore(false);callbacks.current.onInvalidate();setProgress(p=>({...p,phase:'denied'}));};
  const sessionOk=async()=>{const s=await supabase.auth.getSession();if(!valid())return false;if(s.error)throw Error('session');const u=s.data.session?.user;if(!u||u.id!==actor||u.role!=='authenticated'||u.is_anonymous===true){denied();return false;}return true;};
  void (async()=>{setProgress({...initial,phase:'loading'});try{
   if(!await sessionOk())return;let ids:string[],coverage:string;
   if(selectiveEnabled){
    const result=await readSelectiveOrders(createSelectiveOrderSupabasePort(supabase,actor,true),date,abort.signal,20,p=>{if(valid())setProgress({...initial,phase:'loading',total:p.batchTotal,checked:p.checked,verified:p.verified,rejected:p.rejected,coverage:`${p.candidates} identificadores autorizados; se cargan todos.`});},pageCursor,[...loadedIds.current],order=>{if(valid())callbacks.current.onOrder(order);},ALL_AUTHORIZED,PARALLEL_DETAILS);
    if(!valid()||!await sessionOk())return;
    if(result.ok===false){if(result.reason==='denied')denied();else if(result.reason!=='cancelled')setProgress(p=>({...p,phase:'error'}));return;}
    for(const order of result.orders)loadedIds.current.add(order.id);setNextCursor(result.nextCursor);setHasMore(result.hasMore);
    settled=true;setProgress({...initial,phase:'done',total:result.orders.length+result.rejected,checked:result.orders.length+result.rejected,verified:result.orders.length,rejected:result.rejected,coverage:`${result.interrupted?'Carga interrumpida por un error de detalle; se conservan solo los pedidos verificados. ':''}${result.authorizedCandidates} pedidos autorizados para esta jornada. ${result.listTruncated?'Límite de listado alcanzado; no se pueden consultar los pedidos posteriores. ':''}Cobertura ${result.coverage==='partial'?'parcial':'no acreditada'}; altas anteriores al último pedido requieren reiniciar la consulta.`});return;
   }
   {
    const response=await supabase.functions.invoke('p07-verified-order-read',{body:{delivery_date:date}});
    if(!valid()||!await sessionOk())return;if(response.error){const status=(response.error as {context?:{status?:number}}).context?.status;if(status===401||status===403){denied();return;}throw Error('candidates');}
    const parsed=parseDateCandidates(response.data);if(!parsed)throw Error('contract');
    const counts={confirmed:0,presale:0,unknown:0};for(const candidate of parsed.candidates)counts[candidate.sales_status]++;ids=parsed.candidates.filter(candidate=>candidate.sales_status===mode).slice(0,40).map(x=>x.header_id);
    coverage=`${parsed.candidates.length} candidatos por fecha: ${counts.confirmed} confirmados, ${counts.presale} preventas, ${counts.unknown} estado desconocido (clasificación orientativa). Cobertura ${parsed.coverage==='partial'?'parcial':'no acreditada'}; se verifican hasta 40 del grupo solicitado.`;
   }
   setProgress(p=>({...p,total:ids.length,coverage}));let next=0;
   async function worker(){while(valid()){
    const index=next++;if(index>=ids.length)return;const id=ids[index];try{
     if(!await sessionOk())return;const result=await supabase.functions.invoke('p07-verified-order-read',{body:{header_id:id}});
     if(!valid()||!await sessionOk())return;if(result.error){const status=(result.error as {context?:{status?:number}}).context?.status;if(status===401||status===403){denied();return;}setProgress(p=>({...p,checked:p.checked+1,rejected:p.rejected+(status===409?1:0),errors:p.errors+(status===409?0:1)}));continue;}
     const parsed=parseVerifiedOrder(result.data,id);const eligible=parsed?.order.delivery_date===date&&parsed.order.delivery_date_status==='available';if(parsed&&eligible)callbacks.current.onOrder({...parsed.order,verified_at:parsed.consultedAt});
     setProgress(p=>({...p,checked:p.checked+1,verified:p.verified+(eligible?1:0),rejected:p.rejected+(eligible?0:1)}));
    }catch{if(valid())setProgress(p=>({...p,checked:p.checked+1,errors:p.errors+1}));}
   }}
   await Promise.all([worker(),worker()]);if(valid()){settled=true;setProgress(p=>({...p,phase:'done'}));}
  }catch{if(valid()){settled=true;setProgress(p=>({...p,phase:'error'}));}}})();
  return()=>{abort.abort();if(pendingAbort.current===abort)pendingAbort.current=null;generation.current++;if(!settled&&started.current===key)started.current='';};
 },[actor,active,date,mode,attempt,pageCursor,invalidation,accessEpoch]);
 const cancel=()=>{pendingAbort.current?.abort();generation.current++;setProgress(p=>({...p,phase:'cancelled'}));};
 return <details hidden={!active} aria-label="Carga automática de pedidos" className="rounded border border-cyan-700 bg-white p-2 text-sm"><summary className="cursor-pointer font-semibold">Carga de pedidos · {progress.phase==='loading'?progress.checked+'/'+progress.total:progress.phase==='done'?progress.verified+' completos'+(progress.rejected?' · '+progress.rejected+' no verificados':'')+(hasMore?' · INCOMPLETA, abrir para continuar':''):progress.phase==='denied'?'sin autorización':progress.phase==='error'?'error de conexión':progress.phase==='cancelled'?'cancelada':'preparando'}</summary><div role="status">
  {!isCurrentEvaluationDay(date)?'Seleccione la jornada autorizada para esta evaluación: '+enabledDaysLabel()+'.':progress.phase==='idle'?'Preparando carga de pedidos.':progress.phase==='denied'?'No hay autorización para consultar pedidos.':progress.phase==='error'?'No se pudo consultar candidatos para la jornada.':<span>{progress.phase==='loading'?'Verificando pedidos':'Carga de pedidos '+(progress.phase==='cancelled'?'cancelada':'finalizada')}: {progress.checked}/{progress.total} · {progress.verified} completos · {progress.rejected} no verificados · {progress.errors} errores. {progress.coverage} Cada pedido se consulta por separado; no es un corte común.</span>}
  {progress.phase==='loading'&&<button type="button" className="ml-2 rounded border px-2" onClick={cancel}>Cancelar carga</button>}
  {isCurrentEvaluationDay(date)&&progress.phase!=='loading'&&progress.phase!=='denied'&&<button type="button" className="ml-2 rounded border px-2" onClick={()=>setAttempt(n=>n+1)}>Actualizar consulta</button>}
  {selectiveEnabled&&hasMore&&progress.phase==='done'&&<button type="button" className="ml-2 rounded border px-2" onClick={()=>{if(nextCursor===pageCursor)setAttempt(n=>n+1);else setPageCursor(nextCursor);}}>{progress.coverage.startsWith('Carga interrumpida')?'Reintentar desde interrupción':'Consultar siguientes pedidos'}</button>}
  {selectiveEnabled&&pageCursor!==null&&progress.phase==='done'&&<button type="button" className="ml-2 rounded border px-2" onClick={()=>setPageCursor(null)}>Reiniciar desde el primer pedido</button>}
  {!selectiveEnabled&&isCurrentEvaluationDay(date)&&progress.phase!=='loading'&&progress.phase!=='denied'&&<><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('confirmed')}>Consultar confirmados</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('presale')}>Consultar preventas</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('unknown')}>Consultar estado desconocido</button></>}
 </div></details>;
}

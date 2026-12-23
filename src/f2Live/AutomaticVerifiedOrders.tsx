import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {parseVerifiedOrder} from './VerifiedSalesCandidates';
import type {SalesOrder} from './SalesRead';
import {isOperationalDate} from './operationalDay';
import {enabledDaysLabel,isCurrentEvaluationDay} from './authorizedDayScope';
import {createSelectiveOrderSupabasePort,readSafeOrder409} from './selectiveOrderSupabasePort';
import {readSelectiveOrders,defaultRetryPolicy,type RetryPolicy,type UnverifiedOrder} from './selectiveOrderTransport';
import {createSiteOrderPort,type SiteDayDiagnostic} from './siteOrderPort';

type Progress={phase:'idle'|'loading'|'done'|'cancelled'|'denied'|'error';total:number;checked:number;verified:number;rejected:number;errors:number;coverage:string;pending:number;retries:number;waitUntil:number|null};
// Se cargan todos los pedidos autorizados de la jornada; el listado admite como máximo 1000.
const ALL_AUTHORIZED=1000,PARALLEL_DETAILS=10;
const unverifiedReason:Record<string,string>={
 invalid_header_field:'datos de cabecera no válidos',blank_header_title:'referencia de cabecera vacía',duplicate_header_title:'referencia de cabecera duplicada',
 unverified_header_title:'no se acreditó una cabecera única',unaccredited_detail_association:'asociación de líneas no acreditada',partial_detail_page:'lectura de líneas incompleta',
 pilot_detail_limit:'se alcanzó el límite de líneas',detail_title_changed:'cambió la referencia de una línea',detail_disappeared:'una línea dejó de estar disponible',
 source_changed:'la fuente cambió durante la lectura',customer_mismatch:'el cliente no coincide',blank_detail_title:'referencia de línea vacía',orphan_detail_title:'línea sin cabecera acreditada',
 other_validation_issue:'otra validación de la fuente',no_verified_lines:'no hay líneas verificadas',partial_result:'resultado parcial',candidate_changed:'la fuente cambió durante la consulta'
};const initial:Progress={phase:'idle',total:0,checked:0,verified:0,rejected:0,errors:0,coverage:'',pending:0,retries:0,waitUntil:null};
// Reanudaciones automáticas tras una interrupción y espera entre ellas; después queda el botón manual.
const MAX_AUTO_RESUMES=3,AUTO_RESUME_WAIT_MS=15000;
import {parseDateCandidates} from './dateCandidates';
export {parseDateCandidates} from './dateCandidates';

/** Session-only convenience reads; candidates are never treated as complete orders. */
export function AutomaticVerifiedOrders({actor,active,date,onOrder,onInvalidate,invalidation,accessEpoch,onBusy,onSettled,policy,resumeWaitMs}:{key?:string;onBusy?:(busy:boolean)=>void;onSettled?:(day:string)=>void;policy?:RetryPolicy;resumeWaitMs?:number;actor:string;active:boolean;date:string;onOrder:(order:SalesOrder)=>void;onInvalidate:()=>void;invalidation:{current:number};accessEpoch:number}){
 const [siteDiagnostic,setSiteDiagnostic]=useState<SiteDayDiagnostic|null>(null),[proofUnavailable,setProofUnavailable]=useState(0);
 const unattested=useRef(new Set<string>());
 useEffect(()=>{setSiteDiagnostic(null);unattested.current.clear();setProofUnavailable(0);},[actor,date]);
 const [progress,setProgress]=useState<Progress>(initial),[mode,setMode]=useState<'confirmed'|'presale'|'unknown'>('confirmed'),[attempt,setAttempt]=useState(0),[autoPending,setAutoPending]=useState(false),[blockedUntil,setBlockedUntil]=useState<number|null>(null);
 const [pageCursor,setPageCursor]=useState<string|null>(null),[nextCursor,setNextCursor]=useState<string|null>(null),[hasMore,setHasMore]=useState(false),loadedIds=useRef(new Set<string>());
 const [unverified,setUnverified]=useState<{key:string;items:UnverifiedOrder[]}>({key:'',items:[]});
 const retryBase=policy??defaultRetryPolicy,MAX_TOTAL_RETRIES=retryBase.maxTotalRetries;
 const siteEnabled=import.meta.env.VITE_F2_SITE_DAY_READ==='true';
 const selectiveEnabled=siteEnabled||import.meta.env.VITE_ENABLE_P07_SELECTIVE_READ==='true';
 // Por sede se consulta cualquier fecha; sin ello, solo las jornadas que el servidor habilitó a la persona.
 const readable=siteEnabled?isOperationalDate(date):isCurrentEvaluationDay(date);
 const pendingAbort=useRef<AbortController|null>(null),autoResumes=useRef(0),attemptsById=useRef(new Map<string,number>()),blockTimer=useRef<number|null>(null),autoTimer=useRef<number|null>(null),resumeMode=useRef(false),totalRetries=useRef(0);
 const blocked=blockedUntil!==null&&blockedUntil>Date.now();
 const blockFor=(until:number|null)=>{if(blockTimer.current!==null){window.clearTimeout(blockTimer.current);blockTimer.current=null;}setBlockedUntil(until);if(until!==null)blockTimer.current=window.setTimeout(()=>{blockTimer.current=null;setBlockedUntil(null);},Math.max(0,until-Date.now())+50);};
 const clearAuto=()=>{if(autoTimer.current!==null){window.clearTimeout(autoTimer.current);autoTimer.current=null;}setAutoPending(false);};
 useEffect(()=>()=>{if(autoTimer.current!==null)window.clearTimeout(autoTimer.current);if(blockTimer.current!==null)window.clearTimeout(blockTimer.current);},[]);
 useEffect(()=>{onBusy?.(progress.phase==='loading'||autoPending);},[progress.phase,autoPending,onBusy]);
 useEffect(()=>{onSettled?.(!autoPending&&['done','error','cancelled'].includes(progress.phase)?`${actor}:${date}`:'');},[progress.phase,autoPending,onSettled,actor,date]);
 const started=useRef(''),generation=useRef(0),callbacks=useRef({onOrder,onInvalidate});callbacks.current={onOrder,onInvalidate};
 useEffect(()=>{if(accessEpoch>0){generation.current++;loadedIds.current.clear();setUnverified({key:'',items:[]});setNextCursor(null);setHasMore(false);setProgress(p=>({...p,phase:'denied'}));}},[accessEpoch]);
 useEffect(()=>()=>{generation.current++;},[]);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='INITIAL_SESSION')return;
  if(event==='SIGNED_OUT'||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous===true){generation.current++;loadedIds.current.clear();setUnverified({key:'',items:[]});setNextCursor(null);setHasMore(false);setProgress(p=>({...p,phase:'denied'}));}
 });return()=>subscription.unsubscribe();},[actor]);
 useEffect(()=>{
  if(!active||accessEpoch>0||!readable)return;
  const key=`${actor}:${date}:${mode}:${attempt}:${pageCursor??'start'}`;if(started.current===key)return;started.current=key;
  let settled=false;const abort=new AbortController();pendingAbort.current=abort;
  const run=++generation.current,version=invalidation.current;
  const valid=()=>generation.current===run&&invalidation.current===version;
  const denied=()=>{if(!valid())return;generation.current++;loadedIds.current.clear();setUnverified({key:'',items:[]});setNextCursor(null);setHasMore(false);callbacks.current.onInvalidate();setProgress(p=>({...p,phase:'denied'}));};
  const sessionOk=async()=>{const s=await supabase.auth.getSession();if(!valid())return false;if(s.error)throw Error('session');const u=s.data.session?.user;if(!u||u.id!==actor||u.role!=='authenticated'||u.is_anonymous===true){denied();return false;}return true;};
  void (async()=>{setProgress({...initial,phase:'loading'});try{
   if(!await sessionOk())return;let ids:string[],coverage:string;
   if(selectiveEnabled){
    const resuming=resumeMode.current;
    const skip:ReadonlySet<string>|null=resuming?new Set<string>(loadedIds.current):null;resumeMode.current=false;
    if(!resuming&&pageCursor===null)setUnverified({key:`${actor}:${date}`,items:[]});
    const basePort=createSelectiveOrderSupabasePort(supabase,actor,true);
    const result=await readSelectiveOrders(siteEnabled?createSiteOrderPort(basePort,value=>{if(valid())setSiteDiagnostic(value);}):basePort,date,abort.signal,20,p=>{if(valid())setProgress({...initial,phase:'loading',total:p.batchTotal,checked:p.checked,verified:p.verified,rejected:p.rejected,pending:p.pending,retries:p.retries,waitUntil:p.waitUntil,coverage:`${p.candidates} identificadores autorizados; se cargan todos.`});},pageCursor,[...loadedIds.current],order=>{if(valid()){loadedIds.current.add(order.id);if(siteEnabled){if(order.logistics_proof==='recorded')unattested.current.delete(order.id);else unattested.current.add(order.id);setProofUnavailable(unattested.current.size);}callbacks.current.onOrder(order);}},ALL_AUTHORIZED,PARALLEL_DETAILS,{...retryBase,maxTotalRetries:Math.max(0,MAX_TOTAL_RETRIES-totalRetries.current)},skip,attemptsById.current);
    if(!valid()||!await sessionOk())return;
    if(result.ok===false){if(result.reason==='denied')denied();else if(result.reason!=='cancelled')setProgress(p=>({...p,phase:'error'}));return;}
    const diagKey=`${actor}:${date}`;
    setUnverified(previous=>{
     const byId=new Map((resuming&&previous.key===diagKey?previous.items:[]).map(item=>[item.headerId,item]));
     for(const item of result.unverifiedOrders)byId.set(item.headerId,item);
     return {key:diagKey,items:[...byId.values()]};
    });
    for(const order of result.orders)loadedIds.current.add(order.id);setNextCursor(result.nextCursor);setHasMore(result.hasMore);
    totalRetries.current+=result.retries;blockFor(result.notBefore);
    if(result.interrupted&&result.nextCursor&&result.notBefore===null&&!result.permanent&&autoResumes.current<MAX_AUTO_RESUMES&&totalRetries.current<MAX_TOTAL_RETRIES){autoResumes.current++;setAutoPending(true);const resumeFrom=result.nextCursor;autoTimer.current=window.setTimeout(()=>{autoTimer.current=null;setAutoPending(false);resumeMode.current=true;if(resumeFrom===pageCursor)setAttempt(n=>n+1);else setPageCursor(resumeFrom);},resumeWaitMs??AUTO_RESUME_WAIT_MS);}
    settled=true;setProgress({...initial,errors:result.exhausted,retries:totalRetries.current,phase:'done',total:result.orders.length+result.rejected,checked:result.orders.length+result.rejected,verified:result.orders.length,rejected:result.rejected,coverage:`${result.interrupted?'Carga interrumpida por un error de detalle; se conservan solo los pedidos verificados. ':''}${result.authorizedCandidates} pedidos autorizados para esta jornada. ${result.listTruncated?'Límite de listado alcanzado; no se pueden consultar los pedidos posteriores. ':''}Cobertura ${result.coverage==='partial'?'parcial':'no acreditada'}; altas anteriores al último pedido requieren reiniciar la consulta.`});return;
   }
   {
    setUnverified({key:actor+':'+date,items:[]});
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
     if(!valid()||!await sessionOk())return;if(result.error){
      const context=(result.error as {context?:{status?:number;clone?:()=>{json?:()=>Promise<unknown>}}}).context,status=context?.status;
      if(status===401||status===403){denied();return;}
      if(status===409){
       const diagnostic=await readSafeOrder409(context);if(!valid()||!await sessionOk())return;
       const item={headerId:id,...diagnostic};setUnverified(previous=>({key:actor+':'+date,items:[...previous.items.filter(x=>x.headerId!==id),item]}));
      }
      setProgress(p=>({...p,checked:p.checked+1,rejected:p.rejected+(status===409?1:0),errors:p.errors+(status===409?0:1)}));continue;
     }
     const parsed=parseVerifiedOrder(result.data,id);const eligible=parsed?.order.delivery_date===date&&parsed.order.delivery_date_status==='available';if(parsed&&eligible)callbacks.current.onOrder({...parsed.order,verified_at:parsed.consultedAt});
     setProgress(p=>({...p,checked:p.checked+1,verified:p.verified+(eligible?1:0),rejected:p.rejected+(eligible?0:1)}));
    }catch{if(valid())setProgress(p=>({...p,checked:p.checked+1,errors:p.errors+1}));}
   }}
   await Promise.all([worker(),worker()]);if(valid()){settled=true;setProgress(p=>({...p,phase:'done'}));}
  }catch{if(valid()){settled=true;setProgress(p=>({...p,phase:'error'}));}}})();
  return()=>{abort.abort();if(pendingAbort.current===abort)pendingAbort.current=null;generation.current++;if(!settled&&started.current===key)started.current='';};
 },[actor,active,date,mode,attempt,pageCursor,invalidation,accessEpoch]);
 const cancel=()=>{clearAuto();pendingAbort.current?.abort();generation.current++;setProgress(p=>({...p,phase:'cancelled'}));};
 return <details hidden={!active} aria-label="Carga automática de pedidos" className="rounded border border-cyan-700 bg-white p-2 text-sm"><summary className="cursor-pointer font-semibold">Carga de pedidos · {progress.phase==='loading'?progress.checked+'/'+progress.total:progress.phase==='done'?(siteEnabled&&!progress.verified&&!progress.rejected?(siteDiagnostic?.partial?'sin pedidos en lo consultado':'jornada sin pedidos'):progress.verified+' completos')+(progress.rejected?' · '+progress.rejected+' no verificados':'')+(hasMore?' · INCOMPLETA, abrir para continuar':''):progress.phase==='denied'?'sin autorización':progress.phase==='error'?'error de conexión':progress.phase==='cancelled'?'cancelada':'preparando'}</summary><div role="status">
  {siteEnabled&&progress.phase==='done'&&progress.verified>0&&<p>Consultar y planificar no requiere existencias. Acreditar pesadas, emitir tickets y autorizar salidas exige disponibilidad acreditada para la jornada.</p>}
  {siteEnabled&&proofUnavailable>0&&<p role="alert">{proofUnavailable} pedido(s) verificados sin constancia logística disponible; se pueden consultar, pero no planificar hasta acreditar la constancia.</p>}
 {siteEnabled&&siteDiagnostic&&<p role="status">{siteDiagnostic.unknownSiteCount} pedido(s) sin sede determinable en la parte consultada.{siteDiagnostic.partial?' El listado de SharePoint está incompleto; no se afirman ausencias.':''}</p>}
 {!readable?(siteEnabled?'Seleccione una fecha válida para consultar pedidos.':'Seleccione la jornada autorizada para esta evaluación: '+enabledDaysLabel()+'.'):progress.phase==='idle'?'Preparando carga de pedidos.':progress.phase==='denied'?'No hay autorización para consultar pedidos.':progress.phase==='error'?'No se pudo consultar candidatos para la jornada.':<span>{progress.phase==='loading'?'Verificando pedidos':'Carga de pedidos '+(progress.phase==='cancelled'?'cancelada':'finalizada')}: {progress.checked}/{progress.total} · {progress.verified} completos · {progress.rejected} no verificados · {progress.errors} errores. {progress.coverage}{progress.phase==='loading'&&progress.waitUntil?' En espera por el límite de SharePoint: reintento en '+Math.max(1,Math.ceil((progress.waitUntil-Date.now())/1000))+' s.':''}{progress.phase==='loading'?' Pendientes: '+progress.pending+'.':''}{progress.retries?' Reintentos automáticos: '+progress.retries+'.':''}{autoPending?' Reanudación automática en unos segundos.':''}{blocked&&blockedUntil!==null?' Microsoft pidió esperar hasta las '+new Date(blockedUntil).toLocaleTimeString('es-PE')+'; no se puede reanudar antes.':''} Cada pedido se consulta por separado; no es un corte común.</span>}
  {progress.phase==='done'&&unverified.key===`${actor}:${date}`&&unverified.items.length>0&&<ul aria-label="Pedidos no verificados" className="mt-2 list-disc pl-5">{unverified.items.map(item=><li key={item.headerId}>Pedido {item.headerId}: {item.reasons.length?item.reasons.map(reason=>unverifiedReason[reason]??'validación no disponible').join('; '):unverifiedReason[item.code??'']??'motivo no disponible'}.{(item.code||item.reasons.length>0)&&<span className="text-xs"> [{[item.code,...item.reasons].filter(Boolean).join(', ')}]</span>}</li>)}</ul>}
  {(progress.phase==='loading'||autoPending)&&<button type="button" className="ml-2 rounded border px-2" onClick={cancel}>Cancelar carga</button>}
  {readable&&progress.phase!=='loading'&&progress.phase!=='denied'&&<button type="button" className="ml-2 rounded border px-2" disabled={blocked} onClick={()=>{clearAuto();autoResumes.current=0;totalRetries.current=0;attemptsById.current.clear();resumeMode.current=false;setAttempt(n=>n+1);}}>Actualizar consulta</button>}
  {selectiveEnabled&&hasMore&&progress.phase==='done'&&<button type="button" className="ml-2 rounded border px-2" disabled={blocked} onClick={()=>{clearAuto();autoResumes.current=0;totalRetries.current=0;attemptsById.current.clear();resumeMode.current=true;if(nextCursor===pageCursor)setAttempt(n=>n+1);else setPageCursor(nextCursor);}}>{progress.coverage.startsWith('Carga interrumpida')?'Reintentar desde interrupción':'Consultar siguientes pedidos'}</button>}
  {selectiveEnabled&&progress.phase==='cancelled'&&<button type="button" className="ml-2 rounded border px-2" disabled={blocked} onClick={()=>{resumeMode.current=true;totalRetries.current=0;attemptsById.current.clear();setAttempt(n=>n+1);}}>Reanudar carga</button>}
  {selectiveEnabled&&pageCursor!==null&&progress.phase==='done'&&<button type="button" className="ml-2 rounded border px-2" onClick={()=>setPageCursor(null)}>Reiniciar desde el primer pedido</button>}
  {!selectiveEnabled&&readable&&progress.phase!=='loading'&&progress.phase!=='denied'&&<><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('confirmed')}>Consultar confirmados</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('presale')}>Consultar preventas</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('unknown')}>Consultar estado desconocido</button></>}
 </div></details>;
}

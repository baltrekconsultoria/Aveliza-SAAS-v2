import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {parseCandidates,parseVerifiedOrder} from './VerifiedSalesCandidates';
import type {SalesOrder} from './SalesRead';

type Progress={phase:'idle'|'loading'|'done'|'cancelled'|'denied'|'error';total:number;checked:number;verified:number;rejected:number;errors:number;coverage:string};
const initial:Progress={phase:'idle',total:0,checked:0,verified:0,rejected:0,errors:0,coverage:''};
type DateCandidate={header_id:string;sales_status:'confirmed'|'presale'|'unknown'};
export function parseDateCandidates(value:unknown):{candidates:DateCandidate[];coverage:'partial'|'unverified'}|null{
 if(!value||typeof value!=='object')return null;const v=value as Record<string,unknown>;
 if(v.source!=='sharepoint_date_candidates'||v.complete_orders!==false||!['partial','unverified'].includes(String(v.coverage))||!Number.isInteger(v.pages)||Number(v.pages)<0||Number(v.pages)>3||!Number.isInteger(v.excluded_dates)||Number(v.excluded_dates)<0||!Array.isArray(v.candidates)||v.candidates.length>300)return null;
 const entries=v.candidates as Record<string,unknown>[];
 if(entries.some(x=>!x||typeof x!=='object'||typeof x.header_id!=='string'||!/^[1-9][0-9]{0,9}$/.test(x.header_id)||!['confirmed','presale','unknown'].includes(String(x.sales_status)))||new Set(entries.map(x=>x.header_id)).size!==entries.length)return null;
 return {candidates:entries as DateCandidate[],coverage:v.coverage as 'partial'|'unverified'};
}

/** Session-only convenience reads; candidates are never treated as complete orders. */
export function AutomaticVerifiedOrders({actor,active,date,onOrder,onInvalidate,invalidation,accessEpoch}:{actor:string;active:boolean;date:string;onOrder:(order:SalesOrder)=>void;onInvalidate:()=>void;invalidation:{current:number};accessEpoch:number}){
 const [progress,setProgress]=useState<Progress>(initial),[mode,setMode]=useState<'confirmed'|'presale'|'unknown'|'fallback'>('confirmed'),[attempt,setAttempt]=useState(0);
 const started=useRef(''),generation=useRef(0),callbacks=useRef({onOrder,onInvalidate});callbacks.current={onOrder,onInvalidate};
 useEffect(()=>{if(accessEpoch>0){generation.current++;setProgress(p=>({...p,phase:'denied'}));}},[accessEpoch]);
 useEffect(()=>()=>{generation.current++;},[]);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='INITIAL_SESSION')return;
  if(event==='SIGNED_OUT'||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous===true){generation.current++;setProgress(p=>({...p,phase:'denied'}));}
 });return()=>subscription.unsubscribe();},[actor]);
 useEffect(()=>{
  const key=`${date}:${mode}:${attempt}`;if(started.current===key)return;started.current=key;
  const run=++generation.current,version=invalidation.current;
  const valid=()=>generation.current===run&&invalidation.current===version;
  const denied=()=>{if(!valid())return;generation.current++;callbacks.current.onInvalidate();setProgress(p=>({...p,phase:'denied'}));};
  const sessionOk=async()=>{const s=await supabase.auth.getSession();if(!valid())return false;if(s.error)throw Error('session');const u=s.data.session?.user;if(!u||u.id!==actor||u.role!=='authenticated'||u.is_anonymous===true){denied();return false;}return true;};
  void (async()=>{setProgress({...initial,phase:'loading'});try{
   if(!await sessionOk())return;let ids:string[],coverage:string;
   if(mode==='fallback'){
    const response=await supabase.rpc('p07_sales_candidates_read' as never,{p_search:null,p_limit:20} as never);
    if(!valid()||!await sessionOk())return;if(response.error){const e=response.error as {code?:string;status?:number};if(e.code==='42501'||e.status===401||e.status===403){denied();return;}throw Error('candidates');}
    const parsed=parseCandidates(response.data);if(!parsed)throw Error('contract');ids=parsed.candidates.map(c=>c.header_id);coverage='Respaldo por modificación; no identifica la jornada.';
   }else{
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
     const parsed=parseVerifiedOrder(result.data,id);if(parsed)callbacks.current.onOrder({...parsed.order,verified_at:parsed.consultedAt});
     setProgress(p=>({...p,checked:p.checked+1,verified:p.verified+(parsed?1:0),rejected:p.rejected+(parsed?0:1)}));
    }catch{if(valid())setProgress(p=>({...p,checked:p.checked+1,errors:p.errors+1}));}
   }}
   await Promise.all([worker(),worker()]);if(valid())setProgress(p=>({...p,phase:'done'}));
  }catch{if(valid())setProgress(p=>({...p,phase:'error'}));}})();
  return()=>{generation.current++;};
 },[actor,date,mode,attempt,invalidation]);
 const cancel=()=>{generation.current++;setProgress(p=>({...p,phase:'cancelled'}));};
 return <details hidden={!active} aria-label="Carga automática de pedidos" className="rounded border border-cyan-700 bg-white p-2 text-sm"><summary className="cursor-pointer font-semibold">Carga de pedidos · {progress.phase==='loading'?progress.checked+'/'+progress.total:progress.phase==='done'?progress.verified+' completos':progress.phase==='denied'?'sin autorización':progress.phase==='error'?'error de conexión':progress.phase==='cancelled'?'cancelada':'preparando'}</summary><div role="status">
  {progress.phase==='idle'?'Preparando carga de pedidos.':progress.phase==='denied'?'No hay autorización para consultar pedidos.':progress.phase==='error'?'No se pudo consultar candidatos; puede intentar el respaldo por modificación.':<span>{progress.phase==='loading'?'Verificando pedidos':'Carga de pedidos '+(progress.phase==='cancelled'?'cancelada':'finalizada')}: {progress.checked}/{progress.total} · {progress.verified} completos · {progress.rejected} no verificados · {progress.errors} errores. {progress.coverage} Cada pedido se consulta por separado; no es un corte común.</span>}
  {progress.phase==='loading'&&<button type="button" className="ml-2 rounded border px-2" onClick={cancel}>Cancelar carga</button>}
  {progress.phase!=='loading'&&progress.phase!=='denied'&&<button type="button" className="ml-2 rounded border px-2" onClick={()=>setAttempt(n=>n+1)}>Actualizar consulta</button>}
  {progress.phase!=='loading'&&progress.phase!=='denied'&&<><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('confirmed')}>Consultar confirmados</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('presale')}>Consultar preventas</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('unknown')}>Consultar estado desconocido</button><button type="button" className="ml-2 rounded border px-2" onClick={()=>setMode('fallback')}>Respaldo por modificación</button></>}
 </div></details>;
}

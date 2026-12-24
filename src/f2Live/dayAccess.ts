import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {isCurrentEvaluationDay,setEnabledDays} from './authorizedDayScope';
import {syncT1Reads} from './syncT1Reads';

/** Apertura de una jornada: primero se autoriza y solo después se consulta lo que depende de ella. */
export type DayAccess='none'|'opening'|'open'|'closed'|'error';
type Reply={data?:unknown;error?:unknown;status?:number}|null|undefined;
const refused=(reply:Reply)=>(reply?.error as {code?:string}|null|undefined)?.code==='42501'||reply?.status===403;

export function useDayAccess(actor:string,day:string,opens:boolean):{access:DayAccess;retry:()=>void}{
 const [state,setState]=useState<{key:string;access:DayAccess}>({key:'',access:'none'}),[attempt,setAttempt]=useState(0);
 const key=opens&&day?actor+'|'+day:'';
 useEffect(()=>{if(!key)return;let live=true;setState({key,access:'opening'});
  void (async()=>{
   let failed=false;
   try{const opened=await supabase.rpc('f2_eval_ensure_day' as never,{p_day:day} as never) as Reply;failed=!!opened?.error&&!refused(opened);}catch{failed=true;}
   // Las rutas T1 de la sede se conceden antes de recuperar una planificación que las referencie.
   await syncT1Reads(supabase,day);
   try{
    const days=await supabase.rpc('f2_eval_days' as never) as Reply;
    if(!live)return;
    if(days?.error){setState({key,access:refused(days)?'closed':isCurrentEvaluationDay(day)?'open':'error'});return;}
    setEnabledDays(days?.data);
    setState({key,access:isCurrentEvaluationDay(day)?'open':failed?'error':'closed'});
   }catch{if(live)setState({key,access:isCurrentEvaluationDay(day)?'open':'error'});}
  })();
  return()=>{live=false;};
 },[key,attempt]);
 const access:DayAccess=!day?'none':!opens?(isCurrentEvaluationDay(day)?'open':'closed'):state.key===key?state.access:'opening';
 return {access,retry:()=>setAttempt(n=>n+1)};
}

/** Tras un rechazo: distingue una autorización retirada de un fallo que no la afecta o no permite comprobarla. */
export async function accessAfterRefusal(actor:string,day:string):Promise<'revoked'|'held'|'unknown'>{
 try{
  const reply=await supabase.auth.getSession(),session=reply.data.session;
  if(reply.error)return 'unknown';
  if(!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous)return 'revoked';
  const days=await supabase.rpc('f2_eval_days' as never) as Reply;
  if(days?.error)return refused(days)?'revoked':'unknown';
  if(!Array.isArray(days?.data))return 'unknown';
  return days.data.includes(day)?'held':'revoked';
 }catch{return 'unknown';}
}

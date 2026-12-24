import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {loadDraftPurchaseScope,type DraftPurchaseLoadResult} from './loadPurchaseDraft';
import {PurchaseBalanceDraft} from './PurchaseBalanceDraft';
import {syncT1Reads} from './syncT1Reads';

type State={status:'loading'|'unavailable'}|DraftPurchaseLoadResult;
/** Read only through the existing individual authenticated session. */
export function PurchaseBalanceConnected({actor,role,date}:{actor:string;role:string;date:string}){
 const [attempt,setAttempt]=useState(0),[state,setState]=useState<State>({status:'loading'});
 useEffect(()=>{
  const abort=new AbortController();let active=true;
  if(role!=='net09_viewer'&&role!=='administrator'){setState({status:'unavailable'});return()=>{active=false;abort.abort();};}
  const refresh=()=>{if(!active)return;abort.abort();setState({status:'loading'});setAttempt(n=>n+1);};
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==='INITIAL_SESSION')return;
   if(event==='SIGNED_OUT'||!session||session.user.id!==actor||session.user.is_anonymous===true||session.user.role!=='authenticated'){active=false;abort.abort();setState({status:'denied'});}
   else if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED')refresh();
  });
  const onVisible=()=>{if(document.visibilityState==='visible')refresh();};document.addEventListener('visibilitychange',onVisible);
  const timer=window.setTimeout(refresh,60000);
  setState({status:'loading'});
  void syncT1Reads(supabase,date,import.meta.env.VITE_F2_SITE_DAY_READ==='true').then(()=>loadDraftPurchaseScope(actor,date,{
   session:async()=>{const {data,error}=await supabase.auth.getSession(),s=data.session;if(error||!s)return null;return {actor:s.user.id,role:s.user.role??'',isAnonymous:s.user.is_anonymous===true,accessToken:s.access_token};},
   readPage:async(day,offset,signal)=>{const {data,error,status}=await supabase.rpc('t1_ro_purchase_items_by_date_candidate' as never,{p_date:day,p_limit:20,p_offset:offset} as never).abortSignal(signal);return {data,status:error?(error.code==='42501'||error.code==='PGRST301'?403:status||500):status};}
  },abort.signal)).then(result=>{if(active&&!abort.signal.aborted)setState(result);});
  return()=>{active=false;abort.abort();subscription.unsubscribe();document.removeEventListener('visibilitychange',onVisible);window.clearTimeout(timer);};
 },[actor,role,date,attempt]);
 return <section aria-label="Compras consolidadas T1" className="mt-1 text-xs">
  {state.status==='loading'&&<p role="status">Consultando compras autorizadas...</p>}
  {state.status==='unavailable'&&<p>Compras consolidadas: sin alcance acreditado para este perfil.</p>}
  {state.status==='denied'&&<p role="alert">Compras consolidadas: acceso no autorizado o concesión vencida. Consulte con el responsable de accesos.</p>}
  {state.status==='error'&&<p role="alert">No se pudo consultar compras consolidadas. La consulta de rutas requiere concesiones vigentes y puede no estar disponible.</p>}
  {state.status==='ready'&&<PurchaseBalanceDraft result={state}/>}
  {state.status!=='loading'&&<button type="button" className="mt-1 rounded border border-slate-500 px-2" onClick={()=>{setState({status:'loading'});setAttempt(n=>n+1);}}>Actualizar compras</button>}
 </section>;
}

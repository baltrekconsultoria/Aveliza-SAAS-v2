/**
 * AVZ-INT-03 · módulos de despacho autorizados para el usuario, la sede y la jornada (`f2_eval_ticket_modules`, DES-02A.5).
 * Solo se ofrecen los que devuelve el servidor. Sin respuesta o con lista vacía no se puede emitir: no hay valores de respaldo.
 */
import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {desRejection} from './desContract';

export type TicketModules={modules:readonly string[];status:string};
const NONE:readonly string[]=[];
export function useTicketModules(day:string,enabled:boolean):TicketModules{
 const [state,setState]=useState<{key:string;modules:readonly string[];status:string}>({key:'',modules:NONE,status:''}),key=enabled&&day?day:'';
 useEffect(()=>{if(!key)return;let live=true;
  void (async()=>{
   try{
    const reply=await supabase.rpc('f2_eval_ticket_modules' as never,{p_day:key} as never).abortSignal(new AbortController().signal);
    const rows=reply.data as unknown;
    if(!live)return;
    if(reply.error||!Array.isArray(rows)||rows.some(r=>!r||typeof r.moduleCode!=='string'))setState({key,modules:NONE,status:'No se pudieron leer los módulos autorizados'+(reply.error?.message?': '+desRejection(reply.error.message):'.')});
    else setState({key,modules:(rows as {moduleCode:string}[]).map(r=>r.moduleCode),status:rows.length?'':'No hay módulos habilitados para su sede: no se pueden emitir tickets.'});
   }catch{if(live)setState({key,modules:NONE,status:'No se pudieron leer los módulos autorizados.'});}
  })();
  return()=>{live=false;};
 },[key]);
 return state.key===key&&key?state:{modules:NONE,status:key?'Consultando módulos autorizados…':''};
}

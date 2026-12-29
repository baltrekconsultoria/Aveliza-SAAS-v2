import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import type {T2Driver} from './t2Identity';

/**
 * Lectura de choferes T2 (`f2_eval_t2_drivers`, contrato DES-02A). Sin la bandera o ante un error la lista queda vacía
 * y la pantalla indica el dato pendiente. No se consultan choferes T1 ni se inventan.
 */
export function useT2Drivers(day:string,enabled:boolean,refresh=0):{drivers:readonly T2Driver[];error:string}{
 const [state,setState]=useState<{key:string;drivers:readonly T2Driver[];error:string}>({key:'',drivers:NO_T2_DRIVERS,error:''}),key=enabled&&day?day+'|'+refresh:'';
 useEffect(()=>{if(!key)return;let live=true;
  void (async()=>{
   try{
    const reply=await supabase.rpc('f2_eval_t2_drivers' as never,{p_day:day} as never).abortSignal(new AbortController().signal);
    const rows=reply.data as unknown;
    if(!live)return;
    if(reply.error||!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=='string'||typeof r.name!=='string'))setState({key,drivers:NO_T2_DRIVERS,error:'No se pudo leer el maestro de choferes T2'+(reply.error?.message?' ['+reply.error.message+']':'')+'.'});
    else setState({key,drivers:rows as T2Driver[],error:''});
   }catch{if(live)setState({key,drivers:NO_T2_DRIVERS,error:'No se pudo leer el maestro de choferes T2.'});}
  })();
  return()=>{live=false;};
 },[key,day]);
 return state.key===key&&key?{drivers:state.drivers,error:state.error}:{drivers:NO_T2_DRIVERS,error:''};
}
const NO_T2_DRIVERS:readonly T2Driver[]=[];

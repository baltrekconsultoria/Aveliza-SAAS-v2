import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {isCurrentEvaluationDay} from './authorizedDayScope';
import type {SharedTruck} from './t2Assignment';

const empty:ReadonlyMap<string,SharedTruck>=new Map();
/** Ocupación y confirmación que otros operadores tienen en los camiones de la jornada. Solo nombres y jabas; el control definitivo es del servidor. */
export function useSharedTrucks(day:string,enabled:boolean,refreshKey:string){
 const [state,setState]=useState<{day:string;shared:ReadonlyMap<string,SharedTruck>;problem:string}>({day:'',shared:empty,problem:''}),[manual,setManual]=useState(0);
 useEffect(()=>{
  if(!enabled||!isCurrentEvaluationDay(day))return;
  let live=true;
  const failed=()=>setState(current=>({day,shared:current.day===day?current.shared:empty,problem:'No se pudo consultar lo que otros operadores tienen en los camiones.'}));
  void (async()=>{try{
   const reply=await supabase.rpc('f2_eval_truck_status' as never,{p_day:day} as never);
   if(!live)return;
   const rows=reply.data as unknown;
   if(reply.error||!Array.isArray(rows))return failed();
   setState({day,problem:'',shared:new Map((rows as {truck:string;crates:number;confirmed:boolean}[]).map(r=>[r.truck,{crates:Number(r.crates),confirmed:r.confirmed===true}]))});
  }catch{if(live)failed();}})();
  return()=>{live=false;};
 },[day,enabled,refreshKey,manual]);
 const current=enabled&&state.day===day;
 return {shared:current?state.shared:empty,problem:current?state.problem:'',refresh:()=>setManual(n=>n+1)};
}

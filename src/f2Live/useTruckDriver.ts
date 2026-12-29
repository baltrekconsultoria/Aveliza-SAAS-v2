/** Chofer de cada camión en Pesadas: elección de pantalla que se conserva al recargar, y relaciones T2 como sugerencia. */
import {useCallback,useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';

type Picks=Record<string,string>;
const keyOf=(scope:string)=>'f2.chofer.'+scope;
const read=(scope:string):Picks=>{
 try{const value:unknown=JSON.parse(globalThis.localStorage?.getItem(keyOf(scope))??'{}');
  return value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).filter((e):e is [string,string]=>typeof e[1]==='string')):{};}catch{return {};}
};
/** El chofer queda registrado recién al cerrar la carga; hasta entonces es una preferencia de esta pantalla. */
export function useStoredPicks(scope:string):[Picks,(truck:string,driverId:string)=>void]{
 const [state,setState]=useState<{scope:string;picks:Picks}>(()=>({scope,picks:scope?read(scope):{}}));
 const picks=state.scope===scope?state.picks:scope?read(scope):{};
 const set=useCallback((truck:string,driverId:string)=>setState(current=>{
  const next={...(current.scope===scope?current.picks:scope?read(scope):{}),[truck]:driverId};
  if(scope)try{globalThis.localStorage?.setItem(keyOf(scope),JSON.stringify(next));}catch{/* sin almacenamiento no se conserva */}
  return {scope,picks:next};
 }),[scope]);
 return [picks,set];
}

export type DriverRelation={driverId:string;vehicleId:string};
const none:readonly DriverRelation[]=[];
/** Relaciones activas del maestro T2 (chofer–vehículo), como sugerencia. Solo se lee: el maestro únicamente lo deja ver a
 *  administración, así que para los demás no hay sugerencia y el chofer se elige de la lista de la sede. */
export function useDriverRelations(day:string,enabled:boolean):readonly DriverRelation[]{
 const [state,setState]=useState<{day:string;rows:readonly DriverRelation[]}>({day:'',rows:none});
 useEffect(()=>{if(!enabled||!day)return;let live=true;
  void (async()=>{try{
   const reply=await supabase.from('f2_driver_vehicle_assignments' as never).select('driver_id,vehicle_id').is('ended_at',null),rows=reply.data as unknown;
   if(live&&!reply.error&&Array.isArray(rows))setState({day,rows:rows.flatMap((r:{driver_id?:unknown;vehicle_id?:unknown}|null)=>typeof r?.driver_id==='string'&&typeof r.vehicle_id==='string'?[{driverId:r.driver_id,vehicleId:'t2:'+r.vehicle_id}]:[])});
  }catch{/* sin sugerencia */}})();
  return()=>{live=false;};
 },[day,enabled]);
 return enabled&&state.day===day?state.rows:none;
}

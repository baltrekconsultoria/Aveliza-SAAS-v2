import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {listFleetUnits} from '../features/fleetUnits/fleetUnitsRepository';
import {isCurrentEvaluationDay} from './authorizedDayScope';
import {crateDivisor,isUnitCount} from './crateEquivalence';
import type {SalesLine,SalesOrder} from './SalesRead';
import type {SharedTruck} from './t2Assignment';

type Remote={truck:string;vehicle?:string|null;crates:number;confirmed:boolean};
const none:readonly Remote[]=[];
/** Lo que otras sesiones de la sede tienen en los camiones de la jornada y si el usuario puede confirmar. El control definitivo es del servidor.
 *  Un camión se reconoce por su vehículo del maestro y, sin él, por su referencia. */
export function useSharedTrucks(day:string,enabled:boolean,refreshKey:string,vehicles:Record<string,string>){
 const [state,setState]=useState<{day:string;rows:readonly Remote[];canConfirm?:boolean;problem:string}>({day:'',rows:none,problem:''}),[manual,setManual]=useState(0);
 useEffect(()=>{
  if(!enabled||!isCurrentEvaluationDay(day))return;
  let live=true;
  const failed=()=>setState(current=>({day,rows:current.day===day?current.rows:none,canConfirm:current.day===day?current.canConfirm:undefined,problem:'No se pudo consultar lo que otros operadores tienen en los camiones.'}));
  void (async()=>{try{
   const reply=await supabase.rpc('f2_eval_truck_status' as never,{p_day:day} as never);
   if(!live)return;
   const data=reply.data as {canConfirm?:unknown;trucks?:unknown}|null;
   if(reply.error||!data||!Array.isArray(data.trucks))return failed();
   setState({day,problem:'',canConfirm:data.canConfirm===true,rows:data.trucks as Remote[]});
  }catch{if(live)failed();}})();
  return()=>{live=false;};
 },[day,enabled,refreshKey,manual]);
 const current=enabled&&state.day===day,rows=current?state.rows:none;
 const get=(truck:string):SharedTruck|undefined=>{
  const own=rows.filter(r=>r.truck===truck||!!vehicles[truck]&&r.vehicle===vehicles[truck]);
  return own.length?{crates:own.reduce((n,r)=>n+Number(r.crates),0),confirmed:own.some(r=>r.confirmed===true)}:undefined;
 };
 return {shared:{get},canConfirm:current?state.canConfirm:undefined,problem:current?state.problem:'',refresh:()=>setManual(n=>n+1)};
}

export type MasterVehicle={id:string;plate:string;capacity:number};
/** Maestro de vehículos de T1 (fleet_units), solo lectura. Capacidad sin informar: cero. Los tractos no tienen capacidad
 *  propia y no se ofrecen. Con la protección instalada se usa la lectura restringida al operador o supervisor de la
 *  jornada (restricted); antes, la seguridad por fila vigente, que solo deja verlo a administración y programación T1. */
export function useFleetVehicles(day:string,enabled:boolean,restricted:boolean):readonly MasterVehicle[]{
 const [state,setState]=useState<{key:string;list:readonly MasterVehicle[]}>({key:'',list:[]});
 const key=!enabled?'':!restricted?'maestro':isCurrentEvaluationDay(day)?day:'';
 useEffect(()=>{
  if(!key)return;
  let live=true;
  void (async()=>{try{
   let list:MasterVehicle[];
   if(restricted){
    const reply=await supabase.rpc('f2_eval_vehicles' as never,{p_day:key} as never);
    if(reply.error||!Array.isArray(reply.data))return;
    list=reply.data as MasterVehicle[];
   }else list=(await listFleetUnits()).filter(u=>u.estado==='active'&&u.tipoVehiculo==='truck'&&u.supabaseId).map(u=>({id:u.supabaseId!,plate:u.placa,capacity:u.capacidadJabas??0}));
   if(live)setState({key,list});
  }catch{/* sin acceso al maestro quedan los camiones ficticios */}})();
  return()=>{live=false;};
 },[key,restricted]);
 return key&&state.key===key?state.list:[];
}

/** Solo el pollo en unidades con macho o hembra necesita la densidad de la compra; gallina y pavo tienen regla fija. */
const needsDensity=(l:SalesLine)=>isUnitCount(l.unit)&&!!l.supplier_name&&l.bird_type?.trim().toUpperCase()==='POLLO'&&((l.male_quantity??0)>0||(l.female_quantity??0)>0)&&!crateDivisor(l.product_name,l.bird_type,l.supplier_name)&&!/gall|pavo/i.test([l.product_name,l.supplier_name].join(' '));
/** Agrega a cada línea las aves por jaba de las compras de la jornada. Sin respuesta del servidor la línea queda sin equivalencia. */
export function usePurchaseDensities(day:string,enabled:boolean,orders:readonly SalesOrder[]){
 const [state,setState]=useState<{day:string;map:ReadonlyMap<string,readonly number[]>}>({day:'',map:new Map()});
 // El proveedor no se envía: el servidor lee cada pedido (f2-order-limits) y responde por sus líneas.
 const wanted=JSON.stringify(orders.filter(o=>o.lines.some(needsDensity)).map(o=>o.id).sort());
 useEffect(()=>{
  const ids=JSON.parse(wanted) as string[];
  if(!enabled||!ids.length||!isCurrentEvaluationDay(day))return;
  let live=true;
  void (async()=>{try{
   for(let i=0;i<ids.length;i+=40)await supabase.functions.invoke('f2-order-limits',{body:{delivery_date:day,header_ids:ids.slice(i,i+40)}});
   const reply=await supabase.rpc('f2_eval_line_densities' as never,{p_day:day,p_orders:ids} as never);
   const rows=reply.data as unknown;
   if(!live||reply.error||!Array.isArray(rows))return;
   setState({day,map:new Map((rows as {orderId:string;lineId:string;densities:number[]}[]).map(r=>[JSON.stringify([r.orderId,r.lineId]),r.densities]))});
  }catch{/* sin densidad la línea no se asigna */}})();
  return()=>{live=false;};
 },[day,enabled,wanted]);
 // Una lista vacía significa "se consultó y no hay compra"; sin consulta la línea queda como está.
 const enrich=(orderId:string,line:SalesLine):SalesLine=>{const found=state.day===day&&needsDensity(line)?state.map.get(JSON.stringify([orderId,line.id])):undefined;return found?{...line,purchase_densities:found}:line;};
 const order=(o:SalesOrder):SalesOrder=>{const lines=o.lines.map(l=>enrich(o.id,l));return lines.every((l,i)=>l===o.lines[i])?o:{...o,lines};};
 return {line:enrich,order};
}

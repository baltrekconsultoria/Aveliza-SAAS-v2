import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {listFleetUnits} from '../features/fleetUnits/fleetUnitsRepository';
import {isCurrentEvaluationDay} from './authorizedDayScope';
import {crateDivisor,isUnitCount} from './crateEquivalence';
import {densityStatus,loadDensities,type DensityPorts,type DensityProgress,type DensityRow,type DensityStatus} from './purchaseDensityLoader';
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
/** Agrega a cada línea las aves por jaba de las compras de la jornada. Sin respuesta del servidor la línea queda bloqueada, sin equivalencia verificada.
 *  La consulta se hace una vez, cuando termina la carga de pedidos (`loading` en false), y solo para los pedidos que aún no se resolvieron. */
const retryAfterOf=(error:unknown):number|null=>{const raw=(error as {context?:{headers?:{get?:(name:string)=>string|null}}}|null)?.context?.headers?.get?.('Retry-After');const n=raw==null?NaN:Number(raw);return Number.isFinite(n)&&n>0?n:null;};
const densityPorts=(current:()=>boolean):DensityPorts=>({
 current,
 sleep:ms=>new Promise<void>(resolve=>{setTimeout(resolve,ms);}),
 // El proveedor no se envía: el servidor lee cada pedido (f2-order-limits) y responde por sus líneas.
 record:async(day,ids)=>{
  const reply=await supabase.functions.invoke('f2-order-limits',{body:{delivery_date:day,header_ids:ids}});
  const failed=(reply.data as {failed?:unknown}|null)?.failed;
  if(reply.error||!Array.isArray(failed))return {failed:ids,retryAfterS:retryAfterOf(reply.error)};
  return {failed:failed.filter((id):id is string=>typeof id==='string')};
 },
 read:async(day,ids)=>{
  const reply=await supabase.rpc('f2_eval_line_densities' as never,{p_day:day,p_orders:ids} as never);
  return reply.error||!Array.isArray(reply.data)?null:reply.data as DensityRow[];
 },
});
export function usePurchaseDensities(day:string,enabled:boolean,orders:readonly SalesOrder[],loading=false){
 const [state,setState]=useState<{day:string;gen:number;map:ReadonlyMap<string,readonly number[]>;failed:ReadonlySet<string>}>({day:'',gen:0,map:new Map(),failed:new Set()}),[round,setRound]=useState(0);
 const wanted=JSON.stringify(orders.filter(o=>o.lines.some(needsDensity)).map(o=>o.id).sort());
 // Por jornada: pedidos ya resueltos (no se vuelven a pedir), con fallo tras el reintento y la carga en curso.
 const book=useRef({day:'',resolved:new Set<string>(),failed:new Set<string>(),running:false,gen:0});
 if(book.current.day!==day){book.current={day,resolved:new Set(),failed:new Set(),running:false,gen:book.current.gen+1};}
 useEffect(()=>{
  const mine=book.current,gen=mine.gen;
  const todo=(JSON.parse(wanted) as string[]).filter(id=>!mine.resolved.has(id)&&!mine.failed.has(id));
  if(!enabled||loading||mine.running||!todo.length||!isCurrentEvaluationDay(day))return;
  mine.running=true;
  void (async()=>{
   try{
    const apply=(p:DensityProgress)=>{
     if(book.current.gen!==gen)return;
     p.resolved.forEach(id=>mine.resolved.add(id));
     p.failed.forEach(id=>mine.failed.add(id));
     setState(prev=>{const map=new Map(prev.gen===gen?prev.map:new Map<string,readonly number[]>());p.rows.forEach(r=>map.set(JSON.stringify([r.orderId,r.lineId]),r.densities));return {day,gen,map,failed:new Set(mine.failed)};});
    };
    await loadDensities(densityPorts(()=>book.current.gen===gen),day,todo,apply);
   }catch{/* sin densidad la línea no se asigna */}
   finally{if(book.current.gen===gen){mine.running=false;setRound(n=>n+1);}}
  })();
 },[day,enabled,loading,wanted,round]);
 // Lista vacía = "se consultó y la compra no informa densidad"; sin consulta o con fallo la línea queda bloqueada y su estado lo dice.
 const current=state.day===day&&state.gen===book.current.gen;
 const enrich=(orderId:string,line:SalesLine):SalesLine=>{const found=current&&needsDensity(line)?state.map.get(JSON.stringify([orderId,line.id])):undefined;return found?{...line,purchase_densities:found}:line;};
 const order=(o:SalesOrder):SalesOrder=>{const lines=o.lines.map(l=>enrich(o.id,l));return lines.every((l,i)=>l===o.lines[i])?o:{...o,lines};};
 const status=(orderId:string,line:SalesLine):DensityStatus|null=>needsDensity(line)?densityStatus(current?state.map.get(JSON.stringify([orderId,line.id])):undefined,current&&state.failed.has(orderId)):null;
 /** Vuelve a pedir solo los pedidos que fallaron tras el reintento (acción explícita del usuario). */
 const retryFailed=()=>{if(!book.current.failed.size)return;book.current.failed.clear();setState(prev=>prev.gen===book.current.gen?{...prev,failed:new Set()}:prev);setRound(n=>n+1);};
 /** Pedidos cuya consulta de densidad falló tras el reintento y siguen pendientes. */
 const failedCount=current?state.failed.size:0;
 return {line:enrich,order,status,retryFailed,failedCount};
}

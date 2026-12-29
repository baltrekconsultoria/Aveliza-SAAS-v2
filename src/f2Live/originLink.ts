/** Vínculo de una línea de ruta T1 con una asignación. Verifica el destino Bambúes antes de agregarlo; no reserva ni acredita. */
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {supabase} from '../lib/supabase';
import {MAX_ORIGINS_PER_ASSIGNMENT,validateOrigins,type PlanOrigin} from './planOrigins';
import {createRouteSupplyPort,readRouteSupply} from './routeSupplyTransport';

type Plan={id:string;crates:number;male:number|null;female:number|null};
export async function linkOrigin({actor,day,plan,row,crates,male,female,plans,origins,rows,signal}:{actor:string;day:string;plan:Plan;row:PurchaseRow;crates:number;male:number|null;female:number|null;
 plans:readonly Plan[];origins:readonly PlanOrigin[];rows:readonly PurchaseRow[];signal:AbortSignal}):Promise<{origin:PlanOrigin}|{problem:string}>{
 if(!row.routeId)return {problem:'La línea no tiene una ruta identificada.'};
 if(origins.filter(o=>o.assignmentId===plan.id).length>=MAX_ORIGINS_PER_ASSIGNMENT)return {problem:'Se alcanzó el máximo de orígenes para esta asignación.'};
 const next:PlanOrigin={id:crypto.randomUUID(),assignmentId:plan.id,rowId:row.id,routeId:row.routeId,route:row.route,supplier:row.supplier,product:row.product,crates,male,female,routeVersion:row.routeVersion??null};
 const problem=validateOrigins(plans,[...origins,next],rows);if(problem)return {problem};
 const result=await readRouteSupply(createRouteSupplyPort(supabase,actor,true),row.routeId,day,signal);
 if(!result.ok)return {problem:'No se pudo verificar el destino de la ruta; no se agregó el origen.'};
 const v=result.value;
 if(v.destination!=='bambues')return {problem:v.destination==='excluded'?'La ruta abastece Ica o Trapiche: no puede alimentar Bambúes.':'Destino de la ruta no acreditado: no se agregó el origen.'};
 if(v.routeStatus==='cancelled'||v.routeStatus==='annulled')return {problem:'Ruta cancelada o anulada: no computa como abastecimiento.'};
 if(row.routeVersion!==undefined&&row.routeVersion!==null&&row.routeVersion!==v.routeVersion)return {problem:'La ruta cambió de versión; actualice Compras y rutas T1.'};
 return {origin:next};
}

/** Evaluation-only manual links between an assignment and route supply lines. Not receipt, stock or allocation. */
export type PlanOrigin={id:string;assignmentId:string;rowId:string;routeId:string;route:string;supplier:string;product:string;crates:number;male:number|null;female:number|null;routeVersion:number|null};
type PlanLike={id:string;crates:number;male:number|null;female:number|null};
type RowLike={id:string;crates:number|null;product?:string};
export const MAX_ORIGINS_PER_ASSIGNMENT=8;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const nullableUint=(v:unknown)=>v===null||uint(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const sum=(items:readonly (number|null)[])=>items.reduce<number>((n,v)=>n+(v??0),0);

export function originLabel(origin:Pick<PlanOrigin,'supplier'|'product'|'route'>){return `${origin.supplier} · ${origin.product} · ${origin.route}`;}

/** Returns a user-facing reason, or null when the origin set is coherent. */
export function validateOrigins(plans:readonly PlanLike[],origins:readonly PlanOrigin[],rows:readonly RowLike[]|null=null):string|null{
 const ids=new Set<string>();
 for(const o of origins){
  if(!text(o.id)||ids.has(o.id))return 'Origen duplicado o sin identificador.';ids.add(o.id);
  if(!text(o.rowId)||!text(o.routeId)||!text(o.route)||!text(o.supplier)||!text(o.product))return 'Origen incompleto.';
  if(!uint(o.crates)||o.crates<1)return 'Las jabas del origen deben ser un entero mayor que cero.';
  if(!nullableUint(o.male)||!nullableUint(o.female))return 'M/H del origen deben ser enteros no negativos.';
  if(o.male!==null&&o.female!==null&&o.male+o.female!==o.crates)return 'M + H del origen debe coincidir con sus jabas.';
  if((o.male!==null&&o.male>o.crates)||(o.female!==null&&o.female>o.crates))return 'M o H del origen superan sus jabas.';
 }
 for(const plan of plans){
  const own=origins.filter(o=>o.assignmentId===plan.id);
  if(own.length>MAX_ORIGINS_PER_ASSIGNMENT)return 'Demasiados orígenes para una asignación.';
  if(sum(own.map(o=>o.crates))>plan.crates)return 'Los orígenes superan las jabas de la asignación.';
  if(plan.male!==null&&sum(own.map(o=>o.male))>plan.male)return 'Los orígenes superan los machos de la asignación.';
  if(plan.female!==null&&sum(own.map(o=>o.female))>plan.female)return 'Los orígenes superan las hembras de la asignación.';
 }
 if(origins.some(o=>!plans.some(p=>p.id===o.assignmentId)))return 'Hay orígenes de una asignación inexistente.';
 if(rows){
  // Una linea de ruta puede declarar varios productos: el tope rige para la linea y para cada producto.
  for(const o of origins){
   const line=rows.filter(r=>r.id===o.rowId);if(!line.length||line.some(r=>r.crates===null))continue;
   const own=line.find(r=>r.product===o.product),same=origins.filter(x=>x.rowId===o.rowId);
   if(sum(same.map(x=>x.crates))>sum(line.map(r=>r.crates))||own&&sum(same.filter(x=>x.product===o.product).map(x=>x.crates))>(own.crates as number))return 'Un origen de ruta se asignó por encima de sus jabas previstas.';
  }
 }
 return null;
}

/** Strict parse of a restored payload. Unknown shape fails closed. */
export function parseOrigins(raw:unknown):PlanOrigin[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw))return null;
 const out:PlanOrigin[]=[];
 for(const item of raw){
  if(!item||typeof item!=='object'||Array.isArray(item))return null;
  const o=item as Record<string,unknown>;
  if(!text(o.id)||!text(o.assignmentId)||!text(o.rowId)||!text(o.routeId)||!text(o.route)||!text(o.supplier)||!text(o.product)||!uint(o.crates)||!nullableUint(o.male)||!nullableUint(o.female)||!(o.routeVersion===null||uint(o.routeVersion)))return null;
  out.push({id:o.id,assignmentId:o.assignmentId,rowId:o.rowId,routeId:o.routeId,route:o.route,supplier:o.supplier,product:o.product,crates:o.crates,male:o.male as number|null,female:o.female as number|null,routeVersion:o.routeVersion as number|null});
 }
 return out;
}

/** Crates of one origin still open for weighing, given accepted simulated captures. */
export function originRemaining(origin:PlanOrigin,captures:readonly {originId?:string;crates:number}[]){
 return origin.crates-captures.filter(c=>c.originId===origin.id).reduce((n,c)=>n+c.crates,0);
}

/** Picks the origin a capture binds to. Requires an explicit choice when several exist. */
export function resolveCaptureOrigin(origins:readonly PlanOrigin[],chosenId:string,crates:number,captures:readonly {originId?:string;crates:number}[],pendingExcess=false):{ok:true;origin:PlanOrigin|null}|{ok:false;reason:string}{
 if(origins.length===0)return {ok:true,origin:null};
 const origin=origins.length===1?origins[0]:origins.find(o=>o.id===chosenId);
 if(!origin)return {ok:false,reason:'Seleccione el origen de esta pesada.'};
 if(!pendingExcess&&originRemaining(origin,captures)<crates)return {ok:false,reason:'Las jabas superan lo pendiente de este origen.'};
 return {ok:true,origin};
}

/** Jabas que todavía se pueden vincular de esa línea a la asignación, sin pasarse de ninguna de las dos. */
export function linkableCrates(plan:{id:string;crates:number},row:RowLike,origins:readonly Pick<PlanOrigin,'assignmentId'|'rowId'|'product'|'crates'>[]):number{
 const used=(list:readonly {crates:number}[])=>list.reduce((n,o)=>n+o.crates,0);
 return Math.max(0,Math.min(plan.crates-used(origins.filter(o=>o.assignmentId===plan.id)),(row.crates??0)-used(origins.filter(o=>o.rowId===row.id&&o.product===row.product))));
}

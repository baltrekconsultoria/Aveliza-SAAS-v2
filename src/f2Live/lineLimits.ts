import type {SalesLine} from './SalesRead';
import {commercialQuantities} from './commercialQuantities';
import {isKilos,isUnitCount,lineDivisor,loadCrates,verifiedGeneral} from './crateEquivalence';

/** Cantidad asignada en la unidad de origen cuando esta no es la jaba (gallinas y pavos en unidades). */
export type SourceUnits={m:number;h:number;s:number};
export type LimitedPlan={id:string;orderId:string;lineId:string;crates:number;male:number|null;female:number|null;units?:SourceUnits};
export type LineLimit={total:number;male:number|null;female:number|null};

/** Macho, Hembra y Cantidad general son independientes; vacío significa que no hay pedido de ese campo. Null: valor inválido. */
function components(line:SalesLine):{unit:string;quantity:number;male:number;female:number}|null{
 const c=commercialQuantities(line,'sharepoint_verified'),values=[c.quantity,c.male,c.female];
 if(values.some(v=>v.state==='invalid'||v.value!==null&&!Number.isSafeInteger(v.value)))return null;
 const male=c.male.value??0,female=c.female.value??0;
 return {unit:c.unit?.trim().toUpperCase()??'',quantity:verifiedGeneral(c.quantity.value??0,male,female,line.product_name,line.bird_type,line.supplier_name),male,female};
}
/** AVZ-FUN-01: la fuente trae alguna cantidad, asignable o no (incluye preventa y valores inválidos). Vacío o cero no cuentan. */
export const hasRequestedAmount=(line:SalesLine)=>[line.quantity,line.male_quantity,line.female_quantity,line.presale_quantity].some(v=>v!==null&&v!==undefined&&v!==0);
export type LineDemand={load:SourceUnits;divisor:number}|{reason:string};
/** Lo pedido en una línea, en su unidad de origen. Si no puede cargarse, el motivo; null si no pide nada a los camiones. */
export function lineDemand(line:SalesLine):LineDemand|null{
 if(isKilos(line.unit))return null;
 const c=components(line);if(!c)return {reason:'Cantidad comercial inválida'};
 const load={m:c.male,h:c.female,s:c.quantity};
 if(load.m+load.h+load.s===0)return null;
 if(c.unit==='JABAS')return {load,divisor:1};
 const unit=c.unit||'sin unidad';
 if(!isUnitCount(c.unit))return {reason:'Unidad '+unit+' sin equivalencia en jabas'};
 const divisor=lineDivisor(line),hen=/gall/i.test([line.product_name,line.bird_type,line.supplier_name].join(' '))||/^(roja|doble)$/i.test(line.bird_type?.trim()??'');
 if(!divisor)return {reason:hen?'Gallina sin tipo Doble o Roja':!line.purchase_densities?unit+' sin equivalencia confirmada para este producto':line.purchase_densities.length?'Varias densidades de compra ('+line.purchase_densities.join(', ')+'): no se elige ninguna':'Sin densidad de compra para este proveedor y sexo'};
 if(hen&&load.m+load.h>0)return {reason:'Gallina registrada con macho/hembra: pendiente de revisión'};
 return {load,divisor};
}
/** Línea con pedido M/H, en jabas. UND no equivale a JABAS salvo pavo o densidad de compra. */
export function sexedLine(line:SalesLine):{male:number;female:number}|null{
 const c=components(line);if(!c||c.male+c.female===0)return null;
 if(c.unit==='JABAS')return {male:c.male,female:c.female};
 const d=lineDemand(line);
 return d&&'load' in d?{male:Math.ceil(c.male/d.divisor),female:Math.ceil(c.female/d.divisor)}:null;
}

/** Límite comparable en jabas; null si la unidad no permite comparar sin conversión. */
export function lineLimit(line:SalesLine):LineLimit|null{
 const d=lineDemand(line);if(!d||!('load' in d))return null;
 const {load,divisor}=d;
 // Unidades convertidas: tope en jabas calculado una sola vez sobre el total de la línea.
 const total=loadCrates(load,divisor),sexed=load.m+load.h>0;
 return {total,male:sexed?Math.ceil(load.m/divisor):null,female:sexed?Math.ceil(load.h/divisor):null};
}

/** Suma acumulada por pedido/línea contra Cantidad y componentes M/H. Devuelve el motivo del primer exceso. */
export function checkLineLimits(plans:readonly LimitedPlan[],lineOf:(orderId:string,lineId:string)=>SalesLine|undefined):string|null{
 const groups=new Map<string,LimitedPlan[]>();
 for(const p of plans){const key=JSON.stringify([p.orderId,p.lineId]);groups.set(key,[...(groups.get(key)??[]),p]);}
 for(const items of groups.values()){
  const line=lineOf(items[0].orderId,items[0].lineId),limit=line?lineLimit(line):null;if(!limit)continue;
  // Gallinas y pavos repartidos entre camiones: el saldo se controla en unidades de origen; cada camión ocupa sus jabas completas.
  const demand=lineDemand(line!);
  if(demand&&'load' in demand&&demand.divisor>1&&items.some(p=>p.units)){
   const {load,divisor}=demand;
   if(items.some(p=>p.units&&p.crates!==loadCrates(p.units,divisor)))return 'Las jabas no corresponden a las unidades asignadas.';
   // Como en el servidor: una asignación guardada sin unidades cuenta como sus jabas llenas.
   const used=items.map(p=>p.units??{m:(p.male??0)*divisor,h:(p.female??0)*divisor,s:(p.crates-(p.male??0)-(p.female??0))*divisor});
   const sum=(k:'m'|'h'|'s')=>used.reduce((n,u)=>n+u[k],0),ordered=load.m+load.h+load.s;
   if(load.m+load.h>0?(['m','h','s'] as const).some(k=>sum(k)>load[k]):sum('m')+sum('h')+sum('s')>ordered)return `La suma asignada supera las ${ordered} unidades pedidas.`;
   continue;
  }
  const total=items.reduce((n,p)=>n+p.crates,0);
  if(total>limit.total)return `La línea confirma ${limit.total} jabas y ya hay ${total-items[items.length-1].crates} asignadas en la sesión; la suma (${total}) no puede superarlas.`;
  if(limit.male!==null&&items.reduce((n,p)=>n+(p.male??0),0)>limit.male)return `Las jabas macho asignadas superan las ${limit.male} confirmadas por el pedido.`;
  if(limit.female!==null&&items.reduce((n,p)=>n+(p.female??0),0)>limit.female)return `Las jabas hembra asignadas superan las ${limit.female} confirmadas por el pedido.`;
  if(limit.male!==null&&limit.female!==null&&limit.total>limit.male+limit.female&&items.reduce((n,p)=>n+p.crates-(p.male??0)-(p.female??0),0)>limit.total-limit.male-limit.female)return `Las jabas sin sexo declarado superan las ${limit.total-limit.male-limit.female} de Cantidad general.`;
 }
 return null;
}

/** Desglose M/H que resta de una línea M/H, para precargar solo cuando la asignación consume todo el saldo. */
export function remainingSexed(line:SalesLine,others:readonly LimitedPlan[]):{male:number;female:number}|null{
 const s=sexedLine(line);if(!s)return null;
 return {male:s.male-others.reduce((n,p)=>n+(p.male??0),0),female:s.female-others.reduce((n,p)=>n+(p.female??0),0)};
}

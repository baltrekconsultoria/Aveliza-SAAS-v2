import type {SalesLine} from './SalesRead';
import {commercialQuantities} from './commercialQuantities';
import {henDivisor,planningCrates,verifiedGeneral} from './crateEquivalence';

export type LimitedPlan={id:string;orderId:string;lineId:string;crates:number;male:number|null;female:number|null};
export type LineLimit={total:number;male:number|null;female:number|null};

/** Macho, Hembra y Cantidad general son independientes; vacío significa que no hay pedido de ese campo. Null: valor inválido. */
function components(line:SalesLine):{unit:string;quantity:number;male:number;female:number}|null{
 const c=commercialQuantities(line,'sharepoint_verified'),values=[c.quantity,c.male,c.female];
 if(values.some(v=>v.state==='invalid'||v.value!==null&&!Number.isSafeInteger(v.value)))return null;
 const male=c.male.value??0,female=c.female.value??0;
 return {unit:c.unit?.trim().toUpperCase()??'',quantity:verifiedGeneral(c.quantity.value??0,male,female,line.product_name,line.bird_type),male,female};
}
/** Línea con pedido M/H en JABAS. UND (aves) no equivale a JABAS: no se convierte. */
export function sexedLine(line:SalesLine):{male:number;female:number}|null{
 const c=components(line);
 return c&&c.unit==='JABAS'&&c.male+c.female>0?{male:c.male,female:c.female}:null;
}

/** Límite comparable en jabas; null si la unidad no permite comparar sin conversión. */
export function lineLimit(line:SalesLine):LineLimit|null{
 const c=components(line);if(!c)return null;
 if(c.unit==='JABAS'){const total=c.quantity+c.male+c.female;if(total<1)return null;const sexed=c.male+c.female>0;return {total,male:sexed?c.male:null,female:sexed?c.female:null};}
 // Gallinas en unidades: tope en jabas calculado una sola vez sobre el total de la línea.
 if(c.male+c.female===0&&c.quantity>0&&henDivisor(line.product_name,line.bird_type)){const crates=planningCrates(c.quantity,line.unit,line.product_name,line.bird_type);if(crates!==null&&crates>0)return {total:crates,male:null,female:null};}
 return null;
}

/** Suma acumulada por pedido/línea contra Cantidad y componentes M/H. Devuelve el motivo del primer exceso. */
export function checkLineLimits(plans:readonly LimitedPlan[],lineOf:(orderId:string,lineId:string)=>SalesLine|undefined):string|null{
 const groups=new Map<string,LimitedPlan[]>();
 for(const p of plans){const key=JSON.stringify([p.orderId,p.lineId]);groups.set(key,[...(groups.get(key)??[]),p]);}
 for(const items of groups.values()){
  const line=lineOf(items[0].orderId,items[0].lineId),limit=line?lineLimit(line):null;if(!limit)continue;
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

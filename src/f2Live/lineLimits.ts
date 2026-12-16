import type {SalesLine} from './SalesRead';
import {commercialQuantities} from './commercialQuantities';
import {henDivisor,planningCrates} from './crateEquivalence';

export type LimitedPlan={id:string;orderId:string;lineId:string;crates:number;male:number|null;female:number|null};
export type LineLimit={total:number;male:number|null;female:number|null};

/** Línea M/H legítima en JABAS: Macho y Hembra enteros informados (suma>0) y Cantidad general ausente o 0. UND (aves) no equivale a JABAS: no se convierte. */
export function sexedLine(line:SalesLine):{male:number;female:number}|null{
 const c=commercialQuantities(line,'sharepoint_verified');
 if(c.unit?.trim().toUpperCase()!=='JABAS')return null;
 if(c.male.state!=='reported'||c.female.state!=='reported'||c.male.value===null||c.female.value===null)return null;
 if(!Number.isSafeInteger(c.male.value)||!Number.isSafeInteger(c.female.value)||c.male.value+c.female.value<1)return null;
 if(c.quantity.state==='invalid'||(c.quantity.state==='reported'&&(c.quantity.value??0)>0))return null;
 return {male:c.male.value,female:c.female.value};
}

/** Límite comparable en jabas; null si la unidad no permite comparar sin conversión. */
export function lineLimit(line:SalesLine):LineLimit|null{
 const sexed=sexedLine(line);if(sexed)return {total:sexed.male+sexed.female,male:sexed.male,female:sexed.female};
 const c=commercialQuantities(line,'sharepoint_verified');
 if(c.unit?.trim().toUpperCase()==='JABAS'&&c.quantity.state==='reported'&&c.quantity.value!==null&&Number.isSafeInteger(c.quantity.value)&&c.quantity.value>0)return {total:c.quantity.value,male:null,female:null};
 // Gallinas en unidades: tope en jabas calculado una sola vez sobre el total de la línea.
 if(henDivisor(line.product_name,line.bird_type)&&c.quantity.state==='reported'&&c.quantity.value!==null&&Number.isSafeInteger(c.quantity.value)&&c.quantity.value>0){const crates=planningCrates(c.quantity.value,line.unit,line.product_name,line.bird_type);if(crates!==null&&crates>0)return {total:crates,male:null,female:null};}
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
 }
 return null;
}

/** Desglose M/H que resta de una línea M/H, para precargar solo cuando la asignación consume todo el saldo. */
export function remainingSexed(line:SalesLine,others:readonly LimitedPlan[]):{male:number;female:number}|null{
 const s=sexedLine(line);if(!s)return null;
 return {male:s.male-others.reduce((n,p)=>n+(p.male??0),0),female:s.female-others.reduce((n,p)=>n+(p.female??0),0)};
}

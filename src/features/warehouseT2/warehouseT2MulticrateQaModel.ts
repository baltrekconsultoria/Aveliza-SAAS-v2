export interface Ingreso { readonly id:string; readonly label:string; readonly provenance:"QA"; readonly validation:"pendiente" }
export interface Registro { readonly id:string; readonly ingresoId:string; readonly type:string|null; readonly original:number|null; readonly edited:number|null; readonly unit:string }
export interface State { readonly ingresos:readonly Ingreso[]; readonly records:readonly Registro[] }
const idOk=(s:string)=>typeof s==="string" && s.trim().length>0;
const qty=(n:number|null)=>n===null || (Number.isSafeInteger(n) && n>=0);
const validIngreso=(s:State,id:string)=>idOk(id) && s.ingresos.filter(x=>x.id===id && x.provenance==="QA").length===1;
export const recordsFor=(s:State,id:string)=>validIngreso(s,id)?s.records.filter(r=>r.ingresoId===id):[];
export function add(s:State,r:Registro):State {
 if(!validIngreso(s,r.ingresoId)||!idOk(r.id)||s.records.some(x=>x.ingresoId===r.ingresoId&&x.id===r.id)||r.unit!=="jabas"||!qty(r.original)||!qty(r.edited)||(r.type!==null&&typeof r.type!=="string"))return s;
 return {...s,records:[...s.records,{...r}]};
}
export function edit(s:State,ingresoId:string,id:string,type:string|null,edited:number|null):State {
 if(!validIngreso(s,ingresoId)||!idOk(id)||!qty(edited)||(type!==null&&typeof type!=="string")||s.records.filter(r=>r.ingresoId===ingresoId&&r.id===id).length!==1)return s;
 return {...s,records:s.records.map(r=>r.ingresoId===ingresoId&&r.id===id?{...r,type,edited}:r)};
}
export function remove(s:State,ingresoId:string,id:string):State {
 if(!validIngreso(s,ingresoId)||!idOk(id)||s.records.filter(r=>r.ingresoId===ingresoId&&r.id===id).length!==1)return s;
 return {...s,records:s.records.filter(r=>!(r.ingresoId===ingresoId&&r.id===id))};
}
export function diagnostics(s:State,id:string):string[] {
 if(!validIngreso(s,id))return ["Identidad de ingreso ausente o ambigua"];
 const issues:string[]=[];const seen=new Set<string>();const ids=new Set<string>();
 for(const r of recordsFor(s,id)){
  if(!idOk(r.id)||ids.has(r.id))issues.push("Identidad de registro ausente o duplicada");ids.add(r.id);
  const type=r.type?.trim();if(!type)issues.push("Tipo de jaba ausente");else {if(seen.has(type))issues.push("Tipo de jaba duplicado");seen.add(type)}
  if(r.edited===null)issues.push("Cantidad ausente");else if(!qty(r.edited))issues.push("Cantidad inválida");
  if(r.unit!=="jabas")issues.push("Unidad incompatible");
 }
 return [...new Set(issues)];
}
export function total(s:State,id:string):number|null {
 const rows=recordsFor(s,id);if(!rows.length||diagnostics(s,id).length)return null;
 const sum=rows.reduce((n,r)=>n+(r.edited??0),0);return Number.isSafeInteger(sum)?sum:null;
}

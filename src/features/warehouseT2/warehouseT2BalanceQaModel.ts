export type Kind = 'pedido' | 'programado' | 'confirmado' | 'stock' | 'correccion';
export interface RecordQa { id:string; provenance:string; branch:string; date:string; module:string; supplierRef:string; product:string; sex:'Macho'|'Hembra'|'No aplica'; unit:'UND'|'JABAS'; kind:Kind; quantity:number|null }
export interface Mapping { ref:string; supplierId:string; label:string }
export interface Policy { confirmedCoverage:boolean; stockRule:'include'|'exclude'|null }
export function aggregate(records:readonly RecordQa[], mappings:readonly Mapping[], branch:string, module:string, policy:Policy) {
 const diagnostics:string[]=[]; const groups = new Map<string,{supplierId:string; label:string; date:string; product:string; sex:RecordQa['sex']; unit:RecordQa['unit']; records:RecordQa[]}>();
 for (const r of records) {
  if(r.branch!==branch || r.module!==module) continue;
  if(records.filter(x=>x.id===r.id).length!==1) diagnostics.push(`${r.id}: identidad duplicada`);
  const maps=mappings.filter(m=>m.ref===r.supplierRef);
  if(maps.length!==1){diagnostics.push(`${r.id}: proveedor ${maps.length?'ambiguo':'sin mapeo'}`);continue}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)){diagnostics.push(`${r.id}: fecha inválida`);continue}
  if(r.quantity===null || !Number.isFinite(r.quantity) || r.quantity<0){diagnostics.push(`${r.id}: cantidad ausente o inválida`)}
  const m=maps[0]; const key=JSON.stringify([r.date,m.supplierId,r.product,r.sex,r.unit]);
  const g=groups.get(key)??{supplierId:m.supplierId,label:m.label,date:r.date,product:r.product,sex:r.sex,unit:r.unit,records:[]}; g.records.push(r); groups.set(key,g);
 }
 const rows=[...groups.values()].map(g=>{
  const sum=(kind:Kind):number|null=>{const a=g.records.filter(r=>r.kind===kind);const unresolved=records.some(r=>{if(r.branch!==branch||r.module!==module||r.kind!==kind||r.product!==g.product||r.sex!==g.sex||r.unit!==g.unit)return false;const matches=mappings.filter(m=>m.ref===r.supplierRef);const invalidDate=!/^\d{4}-\d{2}-\d{2}$/.test(r.date);return (invalidDate||r.date===g.date)&&(matches.length===0||matches.some(m=>m.supplierId===g.supplierId))&&(invalidDate||matches.length!==1)});return unresolved||!a.length||a.some(r=>records.filter(x=>x.id===r.id).length!==1)||a.some(r=>r.quantity===null||!Number.isFinite(r.quantity)||r.quantity<0)?null:a.reduce((n,r)=>n+r.quantity!,0)};
  const pedido=sum('pedido'), programado=sum('programado'), confirmado=sum('confirmado'), stock=sum('stock'), correccion=sum('correccion');
  const planning=pedido!==null&&programado!==null?programado-pedido:null;
  const available=policy.confirmedCoverage&&policy.stockRule!==null&&confirmado!==null&&(policy.stockRule==='exclude'||stock!==null)?confirmado+(policy.stockRule==='include'?stock!:0):null;
  return {...g,pedido,programado,confirmado,stock,correccion,planning,availability:available!==null&&pedido!==null?available-pedido:null};
 });
 for(const a of rows) if(rows.some(b=>a!==b&&a.date===b.date&&a.supplierId===b.supplierId&&a.product===b.product&&a.sex===b.sex&&a.unit!==b.unit)) diagnostics.push(`${a.supplierId} ${a.product} ${a.sex}: unidades incompatibles`);
 return {rows,diagnostics:[...new Set(diagnostics)]};
}
export function convertHen(input:{product:string; quantity:number; unit:string; factor:number|null; grouping:string|null; rounding:'ceil'|null}):number|null {
 if(!['Gallina doble','Gallina roja'].includes(input.product)||input.unit!=='UND'||!Number.isFinite(input.quantity)||input.quantity<0||input.factor===null||!Number.isFinite(input.factor)||input.factor<=0||!input.grouping||input.rounding!=='ceil')return null;
 return Math.ceil(input.quantity/input.factor);
}

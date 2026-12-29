/** AVZ-FUN-04D · qué líneas asignadas no pueden acreditarse según el estado de sus relaciones QA. */
export type QaRelation={orderId:string;lineId:string;originRowId:string;state:'pending'|'active'|'blocked'|'revoked';reason:string|null};
export type QaPlannedLine={orderId:string;lineId:string;originRowIds:readonly string[];label:string};
const blocked:Record<string,string>={APPROVAL_EXPIRED:'la aprobación venció',SITE_CHANGED:'la sede activa no es la aprobada',LINE_NOT_FOUND:'la línea ya no está en el pedido',LINE_UNIT_CHANGED:'cambió la unidad de la línea',LINE_PRODUCT_CHANGED:'cambió el producto o el tipo de ave',LINE_SUPPLIER_CHANGED:'cambió el proveedor',LINE_WITHOUT_ACCREDITED_CRATES:'la línea no tiene jabas acreditadas',RECEIPT_INVALID:'la recepción aprobada no es válida',SCOPE_CONFLICT:'hay otra compatibilidad registrada para la línea'};

/** Una fila por línea asignada que no puede acreditarse; las demás no aparecen. */
export function relationGaps(relations:readonly QaRelation[],lines:readonly QaPlannedLine[]):{label:string;reason:string}[]{
 const seen=new Set<string>();
 return lines.flatMap(line=>{
  const key=line.orderId+'|'+line.lineId+'|'+line.originRowIds.join();
  if(seen.has(key))return [];
  seen.add(key);
  const own=relations.filter(r=>r.orderId===line.orderId&&r.lineId===line.lineId),active=own.filter(r=>r.state==='active');
  const wanted=line.originRowIds.length?line.originRowIds:[''];
  if(wanted.every(origin=>active.some(r=>r.originRowId===origin)))return [];
  if(active.length)return [{label:line.label,reason:'la relación aprobada no cubre el origen asignado'}];
  const why=own.find(r=>r.state==='blocked')??own.find(r=>r.state==='revoked')??own[0];
  return [{label:line.label,reason:!why?'sin relación aprobada':why.state==='revoked'?'la relación fue revocada':why.state==='pending'?'aprobada, pendiente de que el servidor verifique la línea':blocked[why.reason??'']??'el servidor la mantiene bloqueada'}];
 });
}

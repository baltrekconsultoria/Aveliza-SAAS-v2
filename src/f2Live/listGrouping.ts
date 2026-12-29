/**
 * PES-F2 B1: un registro reúne pesadas de un solo pedido, cliente, camión de reparto, producto (línea),
 * origen de abastecimiento y jornada. Dos camiones del mismo cliente nunca comparten registro.
 * Los registros anteriores, sin `group`, se conservan tal como se grabaron.
 */
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';

export type ListGroup={day:string;orderId:string;lineId:string;trailer:string;originId:string};
export type OpenGroup={key:string;group:ListGroup;customer:string;label:string;originLabel:string;items:EvaluationCapture[]};

export const customerOf=(c:EvaluationCapture)=>c.customer?.trim()||c.assignmentLabel;
export const groupOf=(day:string,c:EvaluationCapture):ListGroup=>({day,orderId:c.orderId,lineId:c.lineId,trailer:c.trailer,originId:c.originId??''});

/** Conserva el orden de la primera pesada de cada grupo. */
export function groupCaptures(day:string,captures:readonly EvaluationCapture[]):OpenGroup[]{
 const out=new Map<string,OpenGroup>();
 for(const c of captures){
  const group=groupOf(day,c),customer=customerOf(c),key=JSON.stringify([group.orderId,group.lineId,customer,group.trailer,group.originId]);
  const own=out.get(key);
  if(own)own.items.push(c);
  else out.set(key,{key,group,customer,label:c.assignmentLabel,originLabel:c.originLabel??'',items:[c]});
 }
 return [...out.values()];
}
export const listCode=(day:string,position:number)=>'TKT-'+day.replaceAll('-','')+'-'+String(position).padStart(2,'0');
export function parseListGroup(raw:unknown):ListGroup|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>,fields=['day','orderId','lineId','trailer','originId'] as const;
 if(fields.some(f=>typeof x[f]!=='string'||(x[f] as string).length>200)||!x.orderId||!x.lineId||!x.trailer)return null;
 return {day:x.day as string,orderId:x.orderId as string,lineId:x.lineId as string,trailer:x.trailer as string,originId:x.originId as string};
}

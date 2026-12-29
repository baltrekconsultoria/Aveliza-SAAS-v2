import {validWeighingCrates} from './warehouseT2QaCrateTypes';
/** Projection of the current evaluation session; never stock or commercial availability. */
export type EvaluationProgress={planned:number|null;weighed:number|null;pending:number|null;status:'Sin pesada'|'Pesada parcial'|'Pesada completa'|'Revisión necesaria'};
type Assignment={id:string;orderId:string;crates:number;trailer?:string;lineId?:string};
type Capture={id?:string;assignmentId:string;orderId:string;crates:number;incidence?:boolean;trailer?:string;lineId?:string;crate?:string};
export type EvaluationIssue={kind:'Asignación duplicada'|'Captura sin asignación'|'Referencia inconsistente'|'Cantidad inválida'|'Exceso o incidencia';assignmentId:string;captureId?:string};
export type EvaluationProjection={byAssignment:Map<string,EvaluationProgress>;byOrder:Map<string,EvaluationProgress>;byTruck:Map<string,EvaluationProgress>;session:EvaluationProgress|null;issues:EvaluationIssue[]};

export function evaluationWeighingProgress(assignments:readonly Assignment[],captures:readonly Capture[]):EvaluationProjection{
 const issues:EvaluationIssue[]=[],counts=new Map<string,number>();
 for(const item of assignments)counts.set(item.id,(counts.get(item.id)??0)+1);
 for(const item of assignments){if(counts.get(item.id)!>1)issues.push({kind:'Asignación duplicada',assignmentId:item.id});if(!item.id||!item.orderId||!Number.isSafeInteger(item.crates)||item.crates<1)issues.push({kind:'Cantidad inválida',assignmentId:item.id});}
 for(const capture of captures){const match=assignments.filter(item=>item.id===capture.assignmentId);const issue=(kind:EvaluationIssue['kind'])=>issues.push({kind,assignmentId:capture.assignmentId,...(capture.id?{captureId:capture.id}:{})});
  if(match.length!==1){issue(match.length?'Asignación duplicada':'Captura sin asignación');continue;}
  const item=match[0];if(capture.orderId!==item.orderId||(capture.lineId!==undefined&&item.lineId!==undefined&&capture.lineId!==item.lineId)||(capture.trailer!==undefined&&item.trailer!==undefined&&capture.trailer!==item.trailer))issue('Referencia inconsistente');
  if(!validWeighingCrates(capture.crates,capture.crate))issue('Cantidad inválida');if(capture.incidence)issue('Exceso o incidencia');
 }
 const summarize=(items:readonly Assignment[],readings:readonly Capture[],affected:boolean):EvaluationProgress=>{
  const validPlan=items.length>0&&items.every(x=>Number.isSafeInteger(x.crates)&&x.crates>0),sumPlan=items.reduce((s,x)=>s+x.crates,0),planned=validPlan&&Number.isSafeInteger(sumPlan)?sumPlan:null;
  const validReadings=readings.every(x=>validWeighingCrates(x.crates,x.crate)),sumReadings=readings.reduce((s,x)=>s+x.crates,0),weighed=validReadings&&Number.isSafeInteger(sumReadings)?sumReadings:null;
  if(affected||planned===null||weighed===null||weighed>planned)return {planned,weighed,pending:null,status:'Revisión necesaria'};
  return {planned,weighed,pending:planned-weighed,status:weighed===0?'Sin pesada':weighed===planned?'Pesada completa':'Pesada parcial'};
 };
 const byAssignment=new Map<string,EvaluationProgress>(),byOrder=new Map<string,EvaluationProgress>(),byTruck=new Map<string,EvaluationProgress>();
 for(const item of assignments){const readings=captures.filter(c=>c.assignmentId===item.id);const value=summarize([item],readings,issues.some(x=>x.assignmentId===item.id));byAssignment.set(item.id,value);if(value.planned!==null&&value.weighed!==null&&value.weighed>value.planned)issues.push({kind:'Exceso o incidencia',assignmentId:item.id});}
 const group=(key:(a:Assignment)=>string|undefined,ref:(c:Capture)=>string|undefined,out:Map<string,EvaluationProgress>)=>{for(const name of new Set(assignments.map(key).filter((x):x is string=>!!x))){const items=assignments.filter(a=>key(a)===name),ids=new Set(items.map(a=>a.id)),readings=captures.filter(c=>ids.has(c.assignmentId)||ref(c)===name);out.set(name,summarize(items,readings,items.some(a=>byAssignment.get(a.id)?.status==='Revisión necesaria')||readings.some(c=>!ids.has(c.assignmentId))));}};
 group(a=>a.orderId,c=>c.orderId,byOrder);group(a=>a.trailer,c=>c.trailer,byTruck);
 const session=assignments.length||captures.length?summarize(assignments,captures,issues.length>0||assignments.some(a=>byAssignment.get(a.id)?.status==='Revisión necesaria')):null;
 return {byAssignment,byOrder,byTruck,session,issues};
}

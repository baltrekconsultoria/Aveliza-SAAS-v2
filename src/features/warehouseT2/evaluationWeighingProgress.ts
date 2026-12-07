/** Session-only comparison; never represents stock or commercial availability. */
export type EvaluationProgress={planned:number;weighed:number|null;pending:number|null;status:'Sin pesada'|'Pesada parcial'|'Pesada completa'|'Revisión necesaria'};
type Assignment={id:string;orderId:string;crates:number};
type Capture={assignmentId:string;orderId:string;crates:number;incidence?:boolean};
export function evaluationWeighingProgress(assignments:readonly Assignment[],captures:readonly Capture[]):{byAssignment:Map<string,EvaluationProgress>;byOrder:Map<string,EvaluationProgress>}{
 const progress=(items:readonly Assignment[],readings:readonly Capture[]):EvaluationProgress=>{
  const planned=items.reduce((sum,item)=>sum+item.crates,0);
  if(!Number.isSafeInteger(planned)||planned<0||items.some(item=>!Number.isSafeInteger(item.crates)||item.crates<1)||readings.some(item=>!Number.isSafeInteger(item.crates)||item.crates<1||item.incidence))return {planned,weighed:null,pending:null,status:'Revisión necesaria'};
  const weighed=readings.reduce((sum,item)=>sum+item.crates,0);
  if(!Number.isSafeInteger(weighed)||weighed>planned)return {planned,weighed:null,pending:null,status:'Revisión necesaria'};
  return {planned,weighed,pending:planned-weighed,status:weighed===0?'Sin pesada':weighed===planned?'Pesada completa':'Pesada parcial'};
 };
 const byAssignment=new Map<string,EvaluationProgress>(),byOrder=new Map<string,EvaluationProgress>();
 for(const item of assignments){const readings=captures.filter(c=>c.assignmentId===item.id);byAssignment.set(item.id,progress([item],readings.some(c=>c.orderId!==item.orderId)?[...readings,{assignmentId:item.id,orderId:item.orderId,crates:0}]:readings));}
 for(const orderId of new Set(assignments.map(item=>item.orderId))){const items=assignments.filter(item=>item.orderId===orderId),readings=captures.filter(c=>c.orderId===orderId),ids=new Set(items.map(item=>item.id));const inconsistent=ids.size!==items.length||items.some(item=>byAssignment.get(item.id)?.status==='Revisión necesaria')||readings.some(c=>!ids.has(c.assignmentId));byOrder.set(orderId,progress(items,inconsistent?[...readings,{assignmentId:'',orderId,crates:0}]:readings));}
 return {byAssignment,byOrder};
}

/*
 * F2-LIVE-DATA.22: validador sintético de contratos, no conectado ni productivo.
 * No asigna permisos, no guarda datos y no convierte unidades ni crea inventario.
 */
const stop=(message)=>{throw new Error(message)};
const qty=(x,label)=>Number.isSafeInteger(x)&&x>=0?x:stop(label+': invalid nonnegative integer');
const unique=(values,label)=>{if(values.some(x=>typeof x!=='string'||!x)||new Set(values).size!==values.length)stop(label+': duplicate or missing id')};
const add=(m,k,v)=>m.set(k,(m.get(k)||0)+v);
const same=(a,b)=>a===b;
const civilDate=(v)=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const x=new Date(v+'T00:00:00Z');
 return Number.isFinite(x.getTime())&&x.toISOString().slice(0,10)===v;
};
export function evaluate(s) {
  if(s?.simulation!==true || !civilDate(s.day) || !Number.isSafeInteger(s.version)||s.version<0)stop('simulation or day invalid');
  for(const k of ['supplies','demands','distributions','assignments','weighings'])if(!Array.isArray(s[k]))stop(k+': missing');
  for(const k of ['supplies','demands','distributions','assignments','weighings'])unique(s[k].map(x=>x.id),k);
  const dm=new Map(s.demands.map(x=>[x.id,x])), ds=new Map(s.distributions.map(x=>[x.id,x])), as=new Map(s.assignments.map(x=>[x.id,x]));
  const distributed=new Map(), assigned=new Map(), weighed=new Map();
  unique(s.supplies.map(x=>x.routeLineId),'supply route line');
  for(const x of s.supplies){
    if(x.day!==s.day||x.unit!=='JABAS'||!x.purchaseItemId||!x.routeLineId||!x.product||!x.supplier||!x.trailer)stop('supply scope');
    qty(x.guide,'guide');qty(x.adjusted,'adjusted');
    if(x.received!==null)stop('receipt not accredited');
  }
  const componentGroups=new Map(), lineRevision=new Map(), lineDimensions=new Map(), demandComponents=new Set();
  for(const d of s.demands){
    if(d.day!==s.day||d.unit!=='JABAS'||!['quantity','male','female'].includes(d.component)||!d.sourceRevision||!d.product||!d.supplier||!d.orderId||!d.sourceLineId)stop('demand scope');
    qty(d.original,'demand');
    const group=JSON.stringify([d.orderId,d.sourceLineId]);
    if(lineRevision.has(group) && lineRevision.get(group)!==d.sourceRevision)stop('mixed source revisions');
    lineRevision.set(group,d.sourceRevision);
    const dimensions=JSON.stringify([d.day,d.unit,d.product,d.supplier]);
    if(lineDimensions.has(group) && lineDimensions.get(group)!==dimensions)stop('source dimension mismatch');
    lineDimensions.set(group,dimensions);
    const componentKey=JSON.stringify([d.orderId,d.sourceLineId,d.component]);
    if(demandComponents.has(componentKey))stop('duplicate commercial component');
    demandComponents.add(componentKey);
    if(!componentGroups.has(group))componentGroups.set(group,new Set());
    if(d.original>0)componentGroups.get(group).add(d.component);
  }
  for(const c of componentGroups.values())if(c.has('quantity')&&(c.has('male')||c.has('female')))stop('commercial component conflict');
  for(const x of s.distributions){
    const d=dm.get(x.demandId);if(!d||x.day!==s.day||!same(x.unit,d.unit)||!same(x.component,d.component)||!same(x.product,d.product)||!same(x.supplier,d.supplier)||x.sourceRevision!==d.sourceRevision)stop('distribution scope or substitution');
    qty(x.quantity,'distribution');add(distributed,d.id,x.quantity);
  }
  for(const d of s.demands)if((distributed.get(d.id)||0)>d.original)stop('demand exceeded');
  for(const x of s.assignments){
    const d=ds.get(x.distributionId);if(!d||x.day!==s.day||!x.truck||!same(x.unit,d.unit)||!same(x.component,d.component))stop('assignment scope');
    if(qty(x.quantity,'assignment')===0)stop('empty assignment');add(assigned,d.id,x.quantity);
  }
  for(const d of s.distributions)if((assigned.get(d.id)||0)>d.quantity)stop('distribution exceeded');
  for(const x of s.weighings){
    const a=as.get(x.assignmentId);if(!a||x.day!==s.day||!same(x.unit,a.unit)||!same(x.component,a.component))stop('weighing scope');
    qty(x.quantity,'weighing');add(weighed,a.id,x.quantity);
  }
  const demands=s.demands.map(d=>({id:d.id,original:d.original,distributed:distributed.get(d.id)||0,unmet:d.original-(distributed.get(d.id)||0)}));
  const distributions=s.distributions.map(d=>({id:d.id,distributed:d.quantity,assigned:assigned.get(d.id)||0,unassigned:d.quantity-(assigned.get(d.id)||0)}));
  const assignments=s.assignments.map(a=>({id:a.id,assigned:a.quantity,weighed:weighed.get(a.id)||0,variance:(weighed.get(a.id)||0)-a.quantity}));
  return {kind:'synthetic_evaluation',day:s.day,version:s.version,supply:s.supplies.map(x=>({id:x.id,purchaseItemId:x.purchaseItemId,routeLineId:x.routeLineId,guide:x.guide,adjusted:x.adjusted,received:null,availability:'not_accredited'})),demands,distributions,assignments,loaded:'not_recorded',dispatched:'not_recorded'};
}
/* La comprobación de versión aquí es solo una simulación secuencial. La
   implementación persistente necesitará comparación y escritura atómicas. */
export function addAssignment(snapshot,expectedVersion,assignment) {
 if(expectedVersion!==snapshot.version)stop('version conflict');
 const next={...snapshot,version:snapshot.version+1,assignments:[...snapshot.assignments,assignment]};
 evaluate(next);return next;
}
/* Hasta decisión funcional, un cambio de distribución con pesadas se bloquea. */
export function changeDistribution(snapshot,expectedVersion,id,newQty){
 if(expectedVersion!==snapshot.version)stop('version conflict');
 const related=new Set(snapshot.assignments.filter(x=>x.distributionId===id).map(x=>x.id));
 if(snapshot.weighings.some(w=>related.has(w.assignmentId)))stop('change after weighing requires decision');
 if(!snapshot.distributions.some(x=>x.id===id))stop('distribution missing');
 const next={...snapshot,version:snapshot.version+1,distributions:snapshot.distributions.map(x=>x.id===id?{...x,quantity:newQty}:x)};
 evaluate(next);return next;
}

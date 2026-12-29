/*
 * F2-LIVE-DATA.22: validador sintético de contratos, no conectado ni productivo.
 * No asigna permisos, no guarda datos y no convierte unidades ni crea inventario.
 */
const stop=(message)=>{throw new Error(message)};
const qty=(x,label)=>Number.isSafeInteger(x)&&x>=0?x:stop(label+': invalid nonnegative integer');
const unique=(values,label)=>{if(values.some(x=>typeof x!=='string'||!x)||new Set(values).size!==values.length)stop(label+': duplicate or missing id')};
const add=(m,k,v)=>{const n=(m.get(k)||0)+v;if(!Number.isSafeInteger(n))stop('quantity overflow');m.set(k,n)};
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
  if(s.sequences!==undefined && s.sequences!==null) {
    if(typeof s.sequences!=='object'||Array.isArray(s.sequences))stop('sequence shape');
    for(const kind of ['zones','trucks','orders']){
      const rows=s.sequences[kind];
      if(rows===undefined||rows===null)continue;
      if(!Array.isArray(rows))stop('sequence shape');
      const keys=[],positions=[];
      for(const row of rows){
        const scope=kind==='orders'?row.truckId:'global';
        const id=kind==='zones'?row.zoneId:kind==='trucks'?row.truckId:row.orderId;
        if(!scope||!id||!Number.isSafeInteger(row.position)||row.position<1)stop('sequence value');
        keys.push(JSON.stringify([scope,id]));positions.push(JSON.stringify([scope,row.position]));
      }
      unique(keys,kind+' sequence identity');unique(positions,kind+' sequence position');
    }
  }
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
    const value=qty(x.quantity,'assignment');
    if(x.state!==undefined && !['active','cancelled'].includes(x.state))stop('assignment state');
    if(x.state==='cancelled'){if(value!==0)stop('cancelled assignment quantity');continue}
    if(value===0)stop('empty assignment');add(assigned,d.id,value);
  }
  for(const d of s.distributions)if((assigned.get(d.id)||0)>d.quantity)stop('distribution exceeded');
  for(const x of s.weighings){
    const a=as.get(x.assignmentId);if(!a||a.state==='cancelled'||x.day!==s.day||!same(x.unit,a.unit)||!same(x.component,a.component))stop('weighing scope');
    qty(x.quantity,'weighing');add(weighed,a.id,x.quantity);
  }
  const demands=s.demands.map(d=>({id:d.id,original:d.original,distributed:distributed.get(d.id)||0,unmet:d.original-(distributed.get(d.id)||0)}));
  const distributions=s.distributions.map(d=>({id:d.id,distributed:d.quantity,assigned:assigned.get(d.id)||0,unassigned:d.quantity-(assigned.get(d.id)||0)}));
  const assignments=s.assignments.map(a=>({id:a.id,assigned:a.quantity,weighed:weighed.get(a.id)||0,variance:(weighed.get(a.id)||0)-a.quantity}));
  const incidents=assignments.filter(x=>x.variance>0).map(x=>({assignmentId:x.id,code:'WEIGHED_EXCEEDS_ASSIGNED',observed:x.weighed,assigned:x.assigned,excess:x.variance,status:'evaluation_review_required'}));
  return {kind:'synthetic_evaluation',day:s.day,version:s.version,incidents,supply:s.supplies.map(x=>({id:x.id,purchaseItemId:x.purchaseItemId,routeLineId:x.routeLineId,guide:x.guide,adjusted:x.adjusted,received:null,availability:'not_accredited'})),demands,distributions,assignments,loaded:'not_recorded',dispatched:'not_recorded'};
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






/* Solo simulación. Una operación persistida debe bloquear y comprobar la
   versión, los límites y los permisos dentro de una misma transacción. */
export function releaseAssignment(snapshot,expectedVersion,assignmentId,newQuantity) {
 evaluate(snapshot);
 if(expectedVersion!==snapshot.version)stop('version conflict');
 const old=snapshot.assignments.find(x=>x.id===assignmentId);
 if(!old || old.state==='cancelled')stop('assignment missing');
 if(snapshot.weighings.some(w=>w.assignmentId===assignmentId))stop('change after weighing requires decision');
 qty(newQuantity,'new assignment');
 if(newQuantity>=old.quantity)stop('release must decrease');
 const next={...snapshot,version:snapshot.version+1,assignments:snapshot.assignments.map(x=>x.id===assignmentId?
   {...x,quantity:newQuantity,state:newQuantity===0?'cancelled':'active',revision:(x.revision??0)+1}:x)};
 evaluate(next);return next;
}

export function versionedDistributionDTO(snapshot) {
 const totals=evaluate(snapshot);
 const totalDemand=new Map(totals.demands.map(x=>[x.id,x]));
 const totalDist=new Map(totals.distributions.map(x=>[x.id,x]));
 const totalAssignment=new Map(totals.assignments.map(x=>[x.id,x]));
 const source=new Map(snapshot.demands.map(x=>[x.id,x]));
 return {
  contract:'aveliza.distribution.v1', mode:'synthetic_evaluation', day:snapshot.day, operational_revision:snapshot.version,
  demand:snapshot.demands.map(d=>({...d,distributed:totalDemand.get(d.id).distributed,unmet:totalDemand.get(d.id).unmet})),
  distributions:snapshot.distributions.map(d=>({...d,revision:d.revision??null,source_order_id:source.get(d.demandId).orderId,
    source_line_id:source.get(d.demandId).sourceLineId,assigned:totalDist.get(d.id).assigned,unassigned:totalDist.get(d.id).unassigned})),
  assignments:snapshot.assignments.map(a=>({...a,revision:a.revision??null,state:a.state??'active',
    truck_sequence:a.truckSequence??null,order_sequence:a.orderSequence??null,
    weighed:totalAssignment.get(a.id).weighed})),
  sequences:snapshot.sequences?structuredClone(snapshot.sequences):{zones:null,trucks:null,orders:null},
  weighings:snapshot.weighings.map(w=>({...w})),incidents:totals.incidents.map(x=>({...x})),
  loaded:'not_recorded',dispatched:'not_recorded',availability:'not_accredited'
 };
}


/* Capturas solo en sesión sintética: exceso queda como incidencia, sin
   concluir que fue autorizado, cargado o despachado. */
export function recordWeighing(snapshot,expectedVersion,weighing) {
 evaluate(snapshot);
 if(expectedVersion!==snapshot.version)stop('version conflict');
 if(qty(weighing?.quantity,'weighing')===0)stop('empty weighing');
 const next={...snapshot,version:snapshot.version+1,weighings:[...snapshot.weighings,weighing]};
 evaluate(next);return next;
}

export function moveAssignment(snapshot,expectedVersion,assignmentId,targetTruck) {
 evaluate(snapshot);
 if(expectedVersion!==snapshot.version)stop('version conflict');
 const old=snapshot.assignments.find(x=>x.id===assignmentId);
 if(!old||old.state==='cancelled')stop('assignment missing');
 if(snapshot.weighings.some(w=>w.assignmentId===assignmentId))stop('change after weighing requires decision');
 if(typeof targetTruck!=='string'||!targetTruck||targetTruck===old.truck)stop('target truck invalid');
 const next={...snapshot,version:snapshot.version+1,assignments:snapshot.assignments.map(x=>x.id===assignmentId?
   {...x,truck:targetTruck,revision:(x.revision??0)+1}:x)};
 evaluate(next);return next;
}

/* No se presume que secuencias conocidas sean vacías cuando faltan.
   Cualquier cambio después de capturar queda bloqueado provisionalmente. */
export function replaceSequences(snapshot,expectedVersion,sequences) {
 evaluate(snapshot);
 if(expectedVersion!==snapshot.version)stop('version conflict');
 if(snapshot.weighings.length)stop('change after weighing requires decision');
 if(!sequences||typeof sequences!=='object'||Array.isArray(sequences)||
    Object.keys(sequences).sort().join(',')!=='orders,trucks,zones')stop('sequence shape');
 const next={...snapshot,version:snapshot.version+1,sequences:structuredClone(sequences)};
 evaluate(next);return next;
}

/* DTO sintético aditivo: eventos suministrados por el fixture, nunca prueba
   de autorización, recepción física, saldo o revisión válida en servidor. */
export function projectOperationalEvents(snapshot,events) {
 evaluate(snapshot);
 if(!events||!Array.isArray(events.adjustments)||!Array.isArray(events.receipts)||!Array.isArray(events.corrections))stop('events missing');
 const audit=(e)=>{if(!e.id||!e.actor||!e.occurred_at||!e.reason)stop('event audit missing')};
 unique([...events.adjustments,...events.receipts,...events.corrections].map(e=>e.id),'events');
 for(const e of events.adjustments){audit(e);qty(e.original,'original');qty(e.adjusted,'adjusted');if(!e.purchase_line_id||e.difference!==e.adjusted-e.original)stop('adjustment invalid')}
 for(const e of events.receipts){audit(e);if(!e.purchase_line_id||!(e.guide_reference===null||typeof e.guide_reference==='string'))stop('receipt invalid')}
 for(const e of events.corrections){audit(e);if(!snapshot.weighings.some(w=>w.id===e.voids_weighing_id))stop('weighing missing')}
 unique(events.corrections.map(e=>e.voids_weighing_id),'voided weighing');
 return {...versionedDistributionDTO(snapshot),operational_events:{adjustments:structuredClone(events.adjustments),
  receipts:structuredClone(events.receipts),corrections:structuredClone(events.corrections)},
  authorization:'not_accredited',availability:'not_accredited',correction_execution:'not_implemented'};
}

// Propuesta funcional aislada; no es autorización, API ni persistencia.
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const fail=message=>{throw new Error(message)};
const clone=state=>structuredClone(state);
export function totals(s){
 const programmed=s.programs.reduce((n,p)=>n+p.programmed,0);
 const assigned=s.programs.flatMap(p=>p.assignments).reduce((n,a)=>n+a.assigned,0);
 const weighed=s.weighings.reduce((n,w)=>n+w.quantity,0);
 return {programmed,assigned,weighed,pending:assigned-weighed,deficit:Math.max(0,programmed-s.capacity)};
}
export function check(s){
 if(!s||s.mode!=='synthetic_evaluation'||typeof s.conflict!=='boolean'||!valid(s.revision)||!valid(s.capacity)||!valid(s.sourceRevision)||!Array.isArray(s.programs)||!Array.isArray(s.weighings)||!Array.isArray(s.history))fail('invalid state');
 const ids=new Set(),weighted=new Map();
 for(const w of s.weighings){if(!w.id||ids.has(w.id)||!w.assignmentId||!valid(w.quantity))fail('invalid weighing');ids.add(w.id);weighted.set(w.assignmentId,(weighted.get(w.assignmentId)||0)+w.quantity)}
 const pids=new Set(),aids=new Set();
 for(const p of s.programs){if(!p.id||pids.has(p.id)||!valid(p.programmed)||!Array.isArray(p.assignments))fail('invalid program');pids.add(p.id);let assigned=0;
  for(const a of p.assignments){if(!a.id||aids.has(a.id)||!valid(a.assigned))fail('invalid assignment');aids.add(a.id);if((weighted.get(a.id)||0)>a.assigned)fail('weighed exceeds assignment');assigned+=a.assigned}
  if(assigned>p.programmed)fail('assigned exceeds program');
 }
 if([...weighted.keys()].some(id=>!aids.has(id)))fail('weighing without assignment');
 return s;
}
export function observe(s,capacity,sourceRevision){
 check(s);if(!valid(capacity)||!valid(sourceRevision)||sourceRevision<=s.sourceRevision)fail('stale observation');
 const next=clone(s);next.capacity=capacity;next.sourceRevision=sourceRevision;next.revision++;
 next.conflict=s.conflict||totals(next).deficit>0;
 next.history.push({type:'observation',revision:next.revision,capacity,sourceRevision});return next;
}
export function reconcile(s,expected,changes,options={}){
 check(s);if(options.simulation!==true||options.allowExample!==true)fail('not enabled');
 if(expected!==s.revision)fail('stale revision');if(!s.conflict)fail('no conflict');
 if(!Array.isArray(changes)||changes.length===0)fail('missing changes');
 const next=clone(s),seen=new Set(),before=totals(s).deficit;
 for(const change of changes){
  if(seen.has(change.programId))fail('duplicate program');seen.add(change.programId);
  const p=next.programs.find(x=>x.id===change.programId);if(!p||!valid(change.programmed)||change.programmed>p.programmed||!Array.isArray(change.assignments))fail('invalid reduction');
  const amap=new Map(change.assignments.map(a=>[a.id,a.assigned]));if(amap.size!==change.assignments.length||amap.size!==p.assignments.length)fail('invalid assignments');
  for(const a of p.assignments){const amount=amap.get(a.id),weighed=next.weighings.filter(w=>w.assignmentId===a.id).reduce((n,w)=>n+w.quantity,0);if(!valid(amount)||amount>a.assigned||amount<weighed)fail('protected weighing');a.assigned=amount}
  p.programmed=change.programmed;
 }
 check(next);const after=totals(next).deficit;if(after>=before)fail('deficit not reduced');
 next.revision++;next.history.push({type:'synthetic_conciliation',revision:next.revision,before,after,programs:clone(s.programs)});
 // Deficit zero is not an authorized closure; other restrictions remain intact.
 return next;
}

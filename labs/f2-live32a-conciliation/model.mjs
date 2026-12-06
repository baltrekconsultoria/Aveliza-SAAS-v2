// Evaluation fixture only: no authentication, persistence or physical availability.
const clone = value => structuredClone(value);
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function qty(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`invalid ${name}`);
}
function ref(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`invalid ${name}`);
}
function authorized(context, permission) {
  if (context?.mode !== 'synthetic_evaluation' || context?.permissions?.[permission] !== true) throw new Error('simulated permission denied');
}
function snapshot(state, event) {
  const next = clone(state);
  ref(event.id, 'event id');
  if (next.history.some(item => item.event.id === event.id)) throw new Error('duplicate event');
  return next;
}
function sum(list, fn) { return list.reduce((total, item) => total + fn(item), 0); }
function validateAmounts(allocations, readings) {
  return allocations.map(a => ({ ...a, weighed: sum(readings.filter(r => r.assignmentId === a.id), r => r.quantity) }));
}
function statusAfter(old, capacity, planned, weighed) {
  if (capacity < weighed) return 'inconsistent';
  if (capacity < planned) return 'conflict';
  if (old === 'inconsistent' || old === 'conflict' || old === 'recovery_pending') return 'recovery_pending';
  return 'normal';
}
function finish(next, event) {
  next.revision++;
  const view = project(next);
  next.history.push({ revision: next.revision, event: clone(event), snapshot: { capacity: next.capacity, status: next.status, locks:clone(next.locks), allocations: clone(next.allocations), readings: clone(next.readings), view } });
  return freeze(next);
}

// This explicit fixture scope never asserts physical stock or commercial coverage.
export const FIXTURE_SCOPE = 'one_resource_jabas_capacity_includes_weighed_no_other_commitments';
export function projectCoverage({ assigned, weighed, capacity, scope }) {
  if (scope !== FIXTURE_SCOPE || assigned == null || weighed == null || capacity == null) return { pending:null, covered:null, uncovered:null, coverage:'unknown' };
  qty(assigned, 'assigned'); qty(weighed, 'weighed'); qty(capacity, 'capacity');
  if (weighed > assigned || capacity < weighed) return { pending:null, covered:null, uncovered:null, coverage:'unknown' };
  const pending=assigned-weighed;
  const covered=Math.min(pending,capacity-weighed);
  return { pending,covered,uncovered:pending-covered,coverage:'synthetic' };
}

export function createEvaluation({ capacity, allocations, coverageScope, locks={} }) {
  qty(capacity, 'capacity');
  if (!Array.isArray(allocations)) throw new Error('invalid allocations');
  if (!locks || typeof locks !== 'object' || Array.isArray(locks)) throw new Error('invalid locks');
  if (Object.keys(locks).some(key=>!['dayClosed','listClosed','laterMovements'].includes(key))) throw new Error('invalid locks');
  const syntheticLocks={dayClosed:locks.dayClosed === undefined ? false : locks.dayClosed,listClosed:locks.listClosed === undefined ? false : locks.listClosed,laterMovements:locks.laterMovements === undefined ? false : locks.laterMovements};
  if (Object.values(syntheticLocks).some(value=>typeof value!=='boolean')) throw new Error('invalid locks');
  const ids = new Set();
  for (const a of allocations) {
    ref(a.id, 'assignment id'); qty(a.planned, 'planned');
    if (ids.has(a.id)) throw new Error('duplicate assignment');
    ids.add(a.id);
    if (a.locked !== undefined && typeof a.locked !== 'boolean') throw new Error('invalid lock');
  }
  const state = { mode:'synthetic_evaluation', coverageScope:coverageScope ?? null, revision:0, capacity, locks:syntheticLocks, allocations:clone(allocations), readings:[], history:[], status:'normal' };
  state.status = statusAfter('normal', capacity, sum(allocations, a => a.planned), 0);
  return freeze(state);
}

export function project(state) {
  const rows = validateAmounts(state.allocations, state.readings);
  const planned = sum(rows, a => a.planned);
  const weighed = sum(rows, a => a.weighed);
  const hasExcess=rows.some(a=>a.weighed>a.planned);
  const coverage=hasExcess ? {pending:null,covered:null,uncovered:null,coverage:'unknown'} : projectCoverage({assigned:planned,weighed,capacity:state.capacity,scope:state.coverageScope});
  return {
    mode:'synthetic_evaluation', capacity:state.capacity, status:state.status, locks:clone(state.locks),
    planned, weighed, ...coverage,
    incidents: rows.filter(a => a.weighed > a.planned).map(a => ({ assignmentId:a.id, code:'WEIGHED_EXCEEDS_ASSIGNED', difference:a.weighed-a.planned }))
      .concat(state.capacity < weighed ? [{ code:'CAPACITY_BELOW_WEIGHED', difference:weighed-state.capacity }] : []),
    rows
  };
}

export function recordReading(state, { eventId, assignmentId, quantity }, context) {
  authorized(context, 'record_reading'); ref(assignmentId, 'assignment id'); qty(quantity, 'reading');
  if (quantity === 0) throw new Error('empty reading');
  const event = { id:eventId, type:'simulated_reading', assignmentId, quantity };
  const next = snapshot(state, event);
  if (!next.allocations.some(a => a.id === assignmentId)) throw new Error('unknown assignment');
  next.readings.push({ id:eventId, assignmentId, quantity, simulated:true });
  const p = project(next);
  next.status = statusAfter(next.status, next.capacity, p.planned, p.weighed);
  return finish(next, event);
}

export function observeCapacity(state, { eventId, capacity }, context) {
  authorized(context, 'observe_capacity'); qty(capacity, 'capacity');
  const event = { id:eventId, type:'capacity_observed', capacity };
  const next = snapshot(state, event); next.capacity = capacity;
  const p = project(next);
  next.status = statusAfter(next.status, capacity, p.planned, p.weighed);
  return finish(next, event);
}

export function adjustUnweighed(state, { eventId, assignmentId, planned }, context) {
  authorized(context, 'adjust_unweighed'); ref(assignmentId, 'assignment id'); qty(planned, 'planned');
  const event = { id:eventId, type:'unweighed_adjustment', assignmentId, planned };
  const next = snapshot(state, event);
  const allocation = next.allocations.find(a => a.id === assignmentId);
  if (!allocation) throw new Error('unknown assignment');
  if (next.locks.dayClosed || next.locks.listClosed || next.locks.laterMovements) throw new Error('operation blocked by synthetic workflow lock');
  if (allocation.locked) throw new Error('assignment locked');
  if (next.status === 'recovery_pending') throw new Error('recovery confirmation pending');
  const weighed = sum(next.readings.filter(r => r.assignmentId === assignmentId), r => r.quantity);
  if (weighed > allocation.planned) throw new Error('assignment incident requires review');
  if (weighed > 0) throw new Error('weighed assignment requires review');
  if (next.status !== 'normal' && planned > allocation.planned) throw new Error('increase blocked during conflict');
  allocation.planned = planned;
  const p = project(next);
  if (next.status === 'normal' && p.planned > next.capacity) throw new Error('capacity exceeded');
  next.status = statusAfter(next.status, next.capacity, p.planned, p.weighed);
  return finish(next, event);
}

export function confirmRecovery(state, { eventId }, context) {
  authorized(context, 'confirm_recovery');
  const event = { id:eventId, type:'recovery_confirmed' };
  const next = snapshot(state, event);
  if (next.status !== 'recovery_pending') throw new Error('recovery not pending');
  const p = project(next);
  if (p.planned > next.capacity || p.weighed > next.capacity) throw new Error('capacity still insufficient');
  if (p.incidents.length) throw new Error('unresolved weighing incident');
  next.status = 'normal';
  return finish(next, event);
}

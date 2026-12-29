// Pure freshness policy. Inputs must come from the trusted replication snapshot.
// This module is not an authorization boundary; server-side commands must recheck.
export const SYNC_INTERVAL_MS = 5 * 60_000;
export const MAX_AGE_MS = 15 * 60_000;
export function evaluateSalesFreshness(state, expectedScope, nowMs) {
  const deny = reason => ({ fresh: false, reason, ageMs: null });
  if (!['PRODUCTIVE','SYNTHETIC_QA'].includes(expectedScope) ||
      !Number.isFinite(nowMs) || !state || state.scope !== expectedScope) return deny('INVALID_CONTEXT');
  if (state.baseline_ready_at == null || state.header_baseline_completed_at == null ||
      state.detail_baseline_completed_at == null) return deny('BASELINE_PENDING');
  const parse = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;
  const [ready, hb, db, hs, ds] = [state.baseline_ready_at,state.header_baseline_completed_at,
    state.detail_baseline_completed_at,state.last_header_sync_at,state.last_detail_sync_at].map(parse);
  if (![ready,hb,db,hs,ds].every(t=>Number.isFinite(t)&&t<=nowMs) ||
      ready<Math.max(hb,db) || hs<hb || ds<db) return deny('INVALID_TIMESTAMPS');
  const ageMs = nowMs - Math.min(hs,ds);
  return {fresh:ageMs<=MAX_AGE_MS,reason:ageMs<=MAX_AGE_MS?'FRESH':'STALE',ageMs};
}

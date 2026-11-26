// Gates adaptados de INT-F03.4D; solo cálculo de sesión QA, sin persistencia.
import { diagnostics, recordsFor, total, type State } from './warehouseT2MulticrateQaModel';
export function multicrateGate(state:State, trip:string, invalid=false) {
 const rows=recordsFor(state,trip), issues=diagnostics(state,trip);
 const sum=rows.reduce((n,r)=>n+(r.edited ?? 0),0);
 const known=rows.some(r=>r.edited!==null) && Number.isSafeInteger(sum) && !issues.some(x=>x!=='Cantidad ausente') && !invalid ? sum : null;
 const definitive=known===null ? null : total(state,trip);
 return {known,definitive,pending:rows.filter(r=>r.edited===null).length,issues,canClose:false as const};
}

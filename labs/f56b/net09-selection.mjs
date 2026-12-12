import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const historical='60a685599244d260b3386264164fdef4';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function selectionSql(actor){
 if(!uuid(actor))throw Error('INVALID_ACTOR');
 let sql=readFileSync('labs/f50b/NET09-Seven-Candidates-Readonly.sql','utf8');
 sql=sql.replace(/^BEGIN TRANSACTION READ ONLY;[ \t]*\r?\n/m,'').replace(/^SET LOCAL statement_timeout=.*;[ \t]*\r?\n/m,'').replace(/^COMMIT;[ \t]*\r?\n?/m,'').replaceAll(":'actor_id'","'"+actor+"'");
 if(sql.includes(":'actor_id'")||/^BEGIN|^COMMIT|^SET LOCAL/m.test(sql))throw Error('TEMPLATE_DRIFT');
 return sql;
}
export function parseSelection(raw,expected=historical){
 let parsed;try{parsed=JSON.parse(raw)}catch{throw Error('CLI_OUTPUT_INVALID')}
 let rows=Array.isArray(parsed)?parsed:(parsed?.rows??parsed?.result);
 if(!Array.isArray(rows)||rows.length!==1)throw Error('CLI_OUTPUT_INVALID');
 const v=rows[0]?.jsonb_build_object??rows[0]?.selection??rows[0];
 if(!v||v.count!==7||v.eligible!==7||v.fingerprint!==expected||!Array.isArray(v.pairs)||v.pairs.length!==7)throw Error('SCOPE_CHANGED');
 const ids=new Set();
 for(const p of v.pairs){
  if(!uuid(p.route_id)||!uuid(p.purchase_order_id)||p.action!=='renew'||!Number.isFinite(Date.parse(p.expected_expires_at))||new Date(p.expected_expires_at).toISOString()!=='2026-12-02T23:00:00.000Z'||ids.has(p.route_id))throw Error('SCOPE_CHANGED');
  ids.add(p.route_id);
 }
 const md5=createHash('md5').update(v.pairs.map(p=>p.route_id+':'+p.purchase_order_id).sort().join(',')).digest('hex');
 if(md5!==expected)throw Error('SCOPE_CHANGED');
 return v;
}
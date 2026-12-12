import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {buildBeforeImages} from '../f50b/before-image.mjs';

const fingerprint=s=>createHash('md5').update(s).digest('hex');
const lit=s=>"'"+String(s).replaceAll("'","''")+"'";
const removePsql=sql=>{
 const marker=sql.indexOf('\\pset format unaligned');
 if(marker<0)throw Error('TEMPLATE_DRIFT');
 const prefix=sql.slice(0,marker).replace(/^\\set ON_ERROR_STOP on\r?\n/m,'');
 if(prefix.includes('\\set')||prefix.includes('\\o'))throw Error('TEMPLATE_DRIFT');
 return prefix;
};
function injectBeforeUpdate(sql,table,columns,expected,marker){
 const fields=columns.map(([name,type])=>type==='text' ? "v->>"+lit(name)+" AS "+name : "(v->>"+lit(name)+")::"+type+" AS "+name).join(',');
 const names=columns.map(([name])=>name).join(',');
 const check="DO $f56b$ BEGIN IF EXISTS (WITH expected AS (SELECT "+fields+" FROM jsonb_array_elements("+lit(JSON.stringify(expected))+"::jsonb) v), delta AS ((SELECT "+names+" FROM "+table+" EXCEPT SELECT "+names+" FROM expected) UNION ALL (SELECT "+names+" FROM expected EXCEPT SELECT "+names+" FROM "+table+")) SELECT 1 FROM delta) THEN RAISE EXCEPTION 'F56B_BEFORE_IMAGE_MISMATCH'; END IF; END $f56b$;\n";
 if(sql.split(marker).length!==2)throw Error('TEMPLATE_DRIFT');
 return sql.replace(marker,check+marker);
}
function singleStatement(sql){
 let body=sql.replace(/^BEGIN;[ \t]*\r?\n/m,'').replace(/^COMMIT;[ \t]*\r?\n?/m,'');
 body=body.replace(/^SET LOCAL statement_timeout\s*=\s*'15s';[ \t]*$/m,"PERFORM pg_catalog.set_config('statement_timeout','15s',true);");
 body=body.replace(/DO \$\$/g,'').replace(/END \$\$;/g,'END;').replace(/DO \$f56b\$/g,'').replace(/END \$f56b\$;/g,'END;');
 if(/\bDO\s+\$\$|\bDO\s+\$f56b\$|^BEGIN;|^COMMIT;/m.test(body))throw Error('TEMPLATE_DRIFT');
 return 'DO $f56b_outer$ BEGIN\n'+body+'\nEND $f56b_outer$;';
}
export function prepareCliBatch({kind,actor,expiry,approvalReference,approved,now=Date.now(),transport='single'},allowedFingerprint='60a685599244d260b3386264164fdef4'){
 if(!['p07','net09'].includes(kind)||!['single','transaction'].includes(transport)||!approved||typeof approved!=='object')throw Error('INVALID_INPUT');
 let orders=[],routes=[];
 if(kind==='p07'){
  if(approved.eligible!==270||approved.withheld_revoked!==0||approved.coverage?.sourceCoverage!=='unverified'||JSON.stringify(approved.coverage?.selectedDays)!=='["2026-12-01"]'||!Array.isArray(approved.manifest)||approved.manifest.length!==270||approved.manifest.some(x=>x.delivery_date!=='2026-12-01'||x.action!=='create'))throw Error('INVALID_APPROVED_MANIFEST');
  orders=approved.manifest;
 }else{
  if(approved.count!==7||approved.eligible!==7||approved.fingerprint!==allowedFingerprint||!Array.isArray(approved.pairs)||approved.pairs.length!==7||approved.pairs.some(x=>x.action!=='renew'))throw Error('INVALID_APPROVED_PAIRS');
  const canonical=approved.pairs.map(x=>x.route_id+':'+x.purchase_order_id).sort().join(',');
  if(fingerprint(canonical)!==approved.fingerprint)throw Error('INVALID_APPROVED_PAIRS');
  routes=approved.pairs;
 }
 const before=buildBeforeImages({actor,expiry,approvalReference,orders,routes},now);
 const template=readFileSync(kind==='p07'?'labs/f51b/p07-grant.sql':'labs/f51b/net09-grant.sql','utf8');
 let sql=removePsql(template);
 if(kind==='p07'){
  const md5=fingerprint([...orders].sort((a,b)=>a.delivery_date.localeCompare(b.delivery_date,'en')||(a.header_id<b.header_id?-1:a.header_id>b.header_id?1:0)).map(x=>x.delivery_date+':'+x.header_id).join(','));
  if(md5!==approved.fingerprint_md5)throw Error('INVALID_APPROVED_MANIFEST');
  sql=sql.replaceAll(":'actor_id'",lit(actor)).replaceAll(":'expiry'",lit(expiry)).replaceAll(":'approved_md5'",lit(md5)).replaceAll(":'manifest_json'",lit(JSON.stringify(orders)));
  sql=injectBeforeUpdate(sql,'f48b_before',[['actor','uuid'],['header_id','text'],['delivery_date','date'],['action','text'],['prior_expiry','timestamptz'],['new_expiry','timestamptz']],before.p07,'UPDATE p07_verified_scope.order_grants');
 }else{
  sql=sql.replaceAll(":'actor_id'",lit(actor)).replaceAll(":'expires_at'",lit(expiry)).replaceAll(":'pairs_json'",lit(JSON.stringify(routes)));
  sql=sql.replace("r.route_date NOT BETWEEN DATE '2026-11-01' AND DATE '2026-12-07'","r.route_date <> DATE '2026-12-01'");
  if(!sql.includes("r.route_date <> DATE '2026-12-01'"))throw Error('TEMPLATE_DRIFT');
  sql=injectBeforeUpdate(sql,'f45b_before',[['actor','uuid'],['route_id','uuid'],['purchase_id','uuid'],['action','text'],['prior_expiry','timestamptz'],['new_expiry','timestamptz']],before.net09,'UPDATE net09_t1_private.route_grants');
 }
 if([":'actor_id'",":'expiry'",":'approved_md5'",":'manifest_json'",":'expires_at'",":'pairs_json'"].some(x=>sql.includes(x))||sql.includes('\\pset')||sql.includes('\\o '))throw Error('TEMPLATE_DRIFT');
 const reverse=readFileSync(kind==='p07'?'labs/f51b/p07-reverse.sql':'labs/f51b/net09-reverse.sql','utf8')
   .replace(/^\\set ON_ERROR_STOP on\r?\n/m,'').replaceAll(":'before_json'",lit(JSON.stringify(kind==='p07'?before.p07:before.net09)));
 if(reverse.includes(":'before_json'")||reverse.includes('\\set'))throw Error('TEMPLATE_DRIFT');
 return {before,grantSql:transport==='transaction'?sql.trimEnd()+'\nCOMMIT;\n':singleStatement(sql),reverseSql:transport==='transaction'?reverse:singleStatement(reverse)};
}
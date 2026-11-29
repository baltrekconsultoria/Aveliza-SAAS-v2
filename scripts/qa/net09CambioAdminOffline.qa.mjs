import assert from 'node:assert/strict';
import {cambioAdmin} from '../ops/net09CambioAdmin.mjs';
const mode=process.argv[2]||'ok', recovery=mode==='recovery';
const actor='22222222-2222-4222-8222-222222222222',target='11111111-1111-4111-8111-111111111111';
const answers=['sb_publishable_synthetic','admin@example.invalid','synthetic-password',mode==='self'?actor:target,'REVISADO',recovery?'RESTAURAR':'ASCENDER'];
const input={async ask(){return answers.shift()},close(){},cancel(){}};
let role=recovery?'administrator':mode==='wrong'?'driver':'buyer', auditRow, writes=0, logout=0;
const transport=async(url,options={})=>{
  if(url.includes('/auth/v1/token')) return Response.json({access_token:'synthetic',user:{id:actor}});
  if(url.endsWith('/auth/v1/logout?scope=local')) {logout++;return new Response(null,{status:204})}
  if(url.includes('/profiles?'))return Response.json([url.includes(actor)?{role:'administrator',is_active:true}:{role,is_active:true}]);
  if(url.endsWith('/rpc/admin_set_user_role')){writes++;const b=JSON.parse(options.body);assert.equal(b.target_user_id,target);assert.equal(b.new_role,recovery?'buyer':'administrator');auditRow={profile_id:target,actor_user_id:actor,action:'set_role',old_role:role,new_role:b.new_role,correlation_id:b.correlation_id};role=b.new_role;return Response.json(null)}
  if(url.includes('/profile_access_audit?')){assert.ok(url.includes(auditRow.correlation_id));return Response.json([mode==='audit'?{...auditRow,old_role:'driver'}:auditRow])}
  throw Error('UNEXPECTED_CALL');
};
await cambioAdmin({input,transport,recovery});
assert.equal(logout,1);
if(mode==='ok'||recovery){assert.equal(writes,1);assert.ok(!process.exitCode)}
else {assert.equal(writes,mode==='audit'?1:0);assert.equal(process.exitCode,1);process.exitCode=0}
console.log(`F5C_CAMBIO_ADMIN_OFFLINE_${mode.toUpperCase()}_PASS`);


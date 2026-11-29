import assert from 'node:assert/strict';
import {desactivar} from '../ops/net09F6DesactivarViewer.mjs';
const mode=process.argv[2]||'ok',actor='22222222-2222-4222-8222-222222222222',target='11111111-1111-4111-8111-111111111111';
const answers=['sb_publishable_synthetic','admin@example.invalid','synthetic-password',mode==='self'?actor:target,'REVISADO','DESACTIVAR'];
const input={async ask(){return answers.shift()},close(){},cancel(){}};
let active=true,writes=0,logout=0,audit;
const transport=async(url,options={})=>{
  if(url.includes('/auth/v1/token'))return Response.json({access_token:'synthetic',user:{id:actor}});
  if(url.endsWith('/auth/v1/logout?scope=local')){logout++;return new Response(null,{status:mode==='logout'?500:204})}
  if(url.includes('/profiles?'))return Response.json([url.includes(actor)?{role:'administrator',is_active:true}:{role:mode==='wrong'?'buyer':'net09_viewer',is_active:active}]);
  if(url.endsWith('/rpc/admin_set_user_active')){writes++;const b=JSON.parse(options.body);assert.equal(b.target_user_id,target);assert.equal(b.active,false);active=false;audit={profile_id:target,actor_user_id:actor,action:'set_active',old_is_active:true,new_is_active:false,correlation_id:b.correlation_id};return Response.json(null)}
  if(url.includes('/profile_access_audit?')){assert.ok(url.includes(audit.correlation_id));return Response.json([mode==='audit'?{...audit,old_is_active:false}:audit])}
  throw Error('UNEXPECTED_SYNTHETIC_CALL');
};
await desactivar({input,transport});assert.equal(logout,1);
if(mode==='ok'){assert.equal(writes,1);assert.ok(!process.exitCode)}else{assert.equal(writes,['audit','logout'].includes(mode)?1:0);assert.equal(process.exitCode,1);process.exitCode=0}
console.log(`F6_DESACTIVAR_OFFLINE_${mode.toUpperCase()}_PASS`);


// Prueba offline focalizada: transporte Auth/RPC simulado, ningún endpoint real.
import assert from 'node:assert/strict';
import {runProfile} from '../ops/net09F5cProfile.mjs';
const negative = process.argv[2] === 'deny';
const logoutFailure = process.argv[2] === 'logout-fail';
const answers=['sb_publishable_synthetic','admin@example.invalid','synthetic-password','11111111-1111-4111-8111-111111111111','NUEVA','ACTIVAR'];
const input = {async ask(){return answers.shift();},close(){},cancel(){}};
const actor='22222222-2222-4222-8222-222222222222';
let target={role:null,is_active:false};
const calls=[];
const transport=async (url,opts={}) => {
  calls.push(String(url));
  assert.equal(new URL(url).host,'tvwjtuotawpamkgtiote.supabase.co');
  if (url.includes('/auth/v1/token')) return Response.json({access_token:'synthetic',user:{id:actor}});
  if (url.endsWith('/auth/v1/logout?scope=local')) { assert.equal(opts.method,'POST'); assert.equal(opts.headers.Authorization,'Bearer synthetic'); return new Response(null,{status:logoutFailure?500:204}); }
  if (url.includes('/profiles?')) return Response.json([url.includes(actor) ? {role:negative?'driver':'administrator',is_active:true} : target]);
  if (url.endsWith('/rpc/admin_set_user_role')) { const b=JSON.parse(opts.body); assert.equal(b.new_role,'net09_viewer'); target={...target,role:b.new_role}; return Response.json(null); }
  if (url.endsWith('/rpc/admin_set_user_active')) { const b=JSON.parse(opts.body); assert.equal(target.role,'net09_viewer'); target={...target,is_active:b.active}; return Response.json(null); }
  throw Error('UNEXPECTED_SYNTHETIC_CALL');
};
await runProfile({input,transport});
const writes=calls.filter(x=>x.includes('/rpc/'));
assert.equal(calls.filter(x=>x.includes('/auth/v1/logout')).length,1);
if (negative || logoutFailure) { assert.equal(writes.length,negative?0:2); assert.equal(process.exitCode,1); process.exitCode=0; }
else { assert.equal(writes.length,2); assert.deepEqual(target,{role:'net09_viewer',is_active:true}); assert.ok(!process.exitCode); }
console.log(negative?'F5C_PROFILE_OFFLINE_DENY_PASS':logoutFailure?'F5C_PROFILE_OFFLINE_LOGOUT_FAIL_PASS':'F5C_PROFILE_OFFLINE_POSITIVE_PASS');


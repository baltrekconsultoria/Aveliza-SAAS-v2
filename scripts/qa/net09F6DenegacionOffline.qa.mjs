import assert from 'node:assert/strict';
import {probarDenegacion} from '../ops/net09F6Denegacion.mjs';
const mode=process.argv[2]||'ok',actor='22222222-2222-4222-8222-222222222222',negative='11111111-1111-4111-8111-111111111111',revoked='33333333-3333-4333-8333-333333333333';
const answers=['sb_publishable_synthetic','viewer@example.invalid','synthetic-password',negative,revoked,'PROBAR'];
const input={async ask(){return answers.shift()},close(){},cancel(){}};
let calls=[],logout=0;
const transport=async(url,opts={})=>{
  if(url.includes('/auth/v1/token'))return Response.json({access_token:'synthetic',user:{id:actor,role:'authenticated'}});
  if(url.endsWith('/auth/v1/logout?scope=local')){logout++;assert.equal(opts.headers.Authorization,'Bearer synthetic');return new Response(null,{status:mode==='logout'?500:204})}
  if(url.includes('/profiles?'))return Response.json([{role:mode==='role'?'buyer':'net09_viewer',is_active:true}]);
  if(url.endsWith('/rpc/t1_ro_route_detail_v1')){const body=JSON.parse(opts.body);calls.push(body);assert.equal(body.p_line_limit,50);assert.equal(opts.headers.apikey,'sb_publishable_synthetic');if(mode==='data')return Response.json({unexpected:'data'});if(mode==='wrong')return Response.json({code:'42501',message:'other'}, {status:403});return Response.json({code:'P0002',message:'NET09_NOT_FOUND',details:null,hint:null},{status:404})}
  throw Error('UNEXPECTED_CALL');
};
await probarDenegacion({input,transport});
assert.equal(logout,1);
if(mode==='ok'){assert.deepEqual(calls.map(x=>x.p_route_id),[negative,revoked]);assert.ok(!process.exitCode)}
else {assert.equal(calls.length,mode==='role'?0:mode==='logout'?2:1);assert.equal(process.exitCode,1);process.exitCode=0}
console.log('F6_DENEGACION_OFFLINE_'+mode.toUpperCase()+'_PASS');


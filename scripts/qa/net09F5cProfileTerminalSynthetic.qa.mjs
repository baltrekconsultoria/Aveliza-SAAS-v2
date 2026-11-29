// Terminal real, transporte exclusivamente simulado: nunca abre conexiones de red.
import assert from 'node:assert/strict';
import {runProfile} from '../ops/net09F5cProfile.mjs';
const actor = '22222222-2222-4222-8222-222222222222';
let target = {role:null,is_active:false};
const transport = async (url, options = {}) => {
  if (url.includes('/auth/v1/token')) return Response.json({access_token:'synthetic-token',user:{id:actor}});
  if (url.endsWith('/auth/v1/logout?scope=local')) return new Response(null,{status:204});
  if (url.includes('/profiles?')) return Response.json([url.includes(actor) ? {role:'administrator',is_active:true} : target]);
  if (url.endsWith('/rpc/admin_set_user_role')) { target={...target,role:JSON.parse(options.body).new_role}; return Response.json(null); }
  if (url.endsWith('/rpc/admin_set_user_active')) { target={...target,is_active:JSON.parse(options.body).active}; return Response.json(null); }
  throw new Error('UNEXPECTED_SYNTHETIC_CALL');
};
await runProfile({transport});
if (!process.exitCode) { assert.deepEqual(target,{role:'net09_viewer',is_active:true}); console.log('F5C_TERMINAL_SYNTHETIC_PASS'); }


// SDK real con fetch completamente simulado: no se abre red.
import assert from 'node:assert/strict';
import {confirmarCorreo} from '../ops/net09ConfirmarCorreo.mjs';
const id='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222';
const pub='sb_publishable_synthetic',secret='sb_secret_synthetic',token='synthetic-access-token';
const answers=[pub,'admin@example.invalid','synthetic-password',secret,id,'new@example.invalid','ACREDITADO','CONFIRMAR'];
let confirmed=false,profileReads=0,adminReads=0,updates=0,logouts=0;
globalThis.fetch=async(url,options={})=>{
  const u=new URL(String(url)),h=new Headers(options.headers);
  assert.equal(u.hostname,'tvwjtuotawpamkgtiote.supabase.co');
  if(u.pathname.endsWith('/auth/v1/token'))return Response.json({access_token:token,refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,user:{id:actor}});
  if(u.pathname.endsWith('/auth/v1/logout')){logouts++;assert.equal(u.searchParams.get('scope'),'local');assert.equal(h.get('authorization'),`Bearer ${token}`);return new Response(null,{status:204})}
  if(u.pathname.endsWith('/rest/v1/profiles')){profileReads++;assert.equal(h.get('apikey'),pub);assert.equal(h.get('authorization'),`Bearer ${token}`);const isActor=u.searchParams.get('id')===`eq.${actor}`;return Response.json(isActor?{role:'administrator',is_active:true}:{role:null,is_active:false})}
  if(u.pathname.endsWith(`/auth/v1/admin/users/${id}`)){assert.equal(h.get('apikey'),secret);if(options.method==='PUT'){updates++;assert.deepEqual(JSON.parse(options.body),{email_confirm:true});confirmed=true}else adminReads++;return Response.json({id,email:'new@example.invalid',last_sign_in_at:null,email_confirmed_at:confirmed?'2026-01-01T00:00:00Z':null})}
  throw Error('UNEXPECTED_SYNTHETIC_CALL');
};
await confirmarCorreo({input:{async ask(){return answers.shift()},close(){},cancel(){}}});
assert.ok(!process.exitCode);assert.ok(profileReads>=4);assert.ok(adminReads>=2);assert.equal(updates,1);assert.equal(logouts,1);
console.log('F5C_CONFIRMAR_CORREO_SDK_OFFLINE_PASS');


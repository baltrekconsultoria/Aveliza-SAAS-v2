import assert from 'node:assert/strict';
import {confirmarCorreo} from '../ops/net09ConfirmarCorreo.mjs';
const mode=process.argv[2]||'ok';
const id='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222';
const answers=['sb_publishable_synthetic','admin@example.invalid','synthetic-password','sb_secret_synthetic',id,'new@example.invalid','ACREDITADO','CONFIRMAR'];
const input={async ask(){return answers.shift()},close(){},cancel(){}};
let confirmed=false,writes=0,profileReads=0,secretProfileReads=0,logouts=0;
const user=()=>({id,email:mode==='email'?'other@example.invalid':'new@example.invalid',last_sign_in_at:mode==='history'?'2026-01-01':null,email_confirmed_at:confirmed?'2026-01-01T00:00:00Z':null});
const makeClient=(_url,key)=>key.startsWith('sb_secret_')?{
  auth:{admin:{async getUserById(target){assert.equal(target,id);return {data:{user:user()},error:null}},async updateUserById(target,body){writes++;assert.equal(target,id);assert.deepEqual(body,{email_confirm:true});confirmed=true;return {error:null}}}},
  from(){secretProfileReads++;throw Error('SECRET_MUST_NOT_READ_PROFILES')}
}:{
  auth:{async signInWithPassword(){return {data:{session:{access_token:'synthetic'},user:{id:mode==='self'?id:actor}},error:null}},async signOut(options){logouts++;assert.deepEqual(options,{scope:'local'});return {error:mode==='logout'?new Error('synthetic'):null}}},
  from(table){assert.equal(table,'profiles');return {select(){return {eq(_field,target){return {async maybeSingle(){profileReads++;return {data:target===actor?{role:mode==='admin'?'buyer':'administrator',is_active:true}:{role:mode==='role'?'buyer':null,is_active:false},error:null}}}}}}}}
};
await confirmarCorreo({input,makeClient});
assert.equal(secretProfileReads,0);assert.equal(logouts,1);
if(mode==='ok'){assert.equal(writes,1);assert.ok(confirmed);assert.ok(profileReads>=4);assert.ok(!process.exitCode)}
else {assert.equal(writes,mode==='logout'?1:0);assert.equal(process.exitCode,1);process.exitCode=0}
console.log('F5C_CONFIRMAR_CORREO_OFFLINE_'+mode.toUpperCase()+'_PASS');


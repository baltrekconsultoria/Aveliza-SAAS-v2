import assert from 'node:assert/strict';
import {confirmarCorreo} from '../ops/net09ConfirmarCorreo.mjs';
const mode = process.argv[2] || 'ok';
const id = '11111111-1111-4111-8111-111111111111';
const answers = ['sb_secret_synthetic',id,'new@example.invalid','ACREDITADO','CONFIRMAR'];
const input = {async ask(){return answers.shift()},close(){},cancel(){}};
let confirmed = false, writes = 0;
const user = () => ({id,email:mode === 'email' ? 'other@example.invalid' : 'new@example.invalid',last_sign_in_at:null,email_confirmed_at:confirmed?'2026-01-01T00:00:00Z':null});
const makeClient = () => ({auth:{admin:{async getUserById(){return {data:{user:user()},error:null}},async updateUserById(target, body){writes++;assert.equal(target,id);assert.deepEqual(body,{email_confirm:true});confirmed=true;return {error:null}}}},from(){return {select(){return {eq(){return {async maybeSingle(){return {data:{role:mode==='role'?'buyer':null,is_active:false},error:null}}}}}}}}});
await confirmarCorreo({input,makeClient});
if (mode === 'ok') {assert.equal(writes,1);assert.ok(confirmed);assert.ok(!process.exitCode)}
else {assert.equal(writes,0);assert.equal(process.exitCode,1);process.exitCode=0}
console.log('F5C_CONFIRMAR_CORREO_OFFLINE_'+mode.toUpperCase()+'_PASS');


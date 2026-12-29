// Ensayo offline limitado al handler versionado; no certifica el preflight SQL alojado.
import assert from 'node:assert/strict';
import {createHandler} from '../../supabase/functions/t2-inventory-pilot/handler';
const net09='00000000-0000-4000-8000-000000000001';
const existingAdmin='00000000-0000-4000-8000-000000000002';
let calls=0;
const handler=createHandler({enabled:true,allowedActors:new Set([existingAdmin]),allowedOrigins:new Set(['https://qa.example.invalid']),authenticate:async()=>net09,preflight:async()=>{calls++;return null;}});
const result=await handler(new Request('https://qa.example.invalid',{method:'POST',headers:{Origin:'https://qa.example.invalid',Authorization:'Bearer synthetic'},body:JSON.stringify({operation:'preflight'})}));
assert.equal(result.status,403);
assert.equal(calls,0);
console.log('F3C inventory handler: identity outside allowlist denied before preflight PASS');

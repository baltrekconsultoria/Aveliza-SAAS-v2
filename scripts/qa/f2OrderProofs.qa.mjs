// FUN-03: orders in use are verified again before the server's 10-minute verification expires. Synthetic data only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const source=readFileSync(new URL('../../src/f2Live/orderProofs.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {PROOF_RENEW_AFTER_MS,noteOrderProof,verifiedOrderIds,referencedOrderIds,staleOrderIds,renewOrderProofs}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

assert.ok(PROOF_RENEW_AFTER_MS<10*60_000,'renewal happens before the server verification expires');
const day='2050-12-24',A='actor-a',B='actor-b';
const payload={plans:[{orderId:'11'},{orderId:'ADIC-1'}],captures:[{orderId:'12'}],history:[{before:{orderId:'13'},after:null},{before:null,after:{orderId:'14'}},{action:'x'}],gridDistribution:{cells:[{orderId:'15'},{orderId:'11'}]}};
assert.deepEqual(referencedOrderIds(payload,null,undefined,{plans:[{orderId:'16'}]}).sort(),['11','12','13','14','15','16'],'every reference the server checks, without non-commercial ids');

noteOrderProof(A,day,'11',1000);noteOrderProof(A,day,'12',1000+PROOF_RENEW_AFTER_MS);noteOrderProof(B,day,'99',1000);noteOrderProof(A,'2050-12-23','98',1000);
assert.deepEqual(verifiedOrderIds(A,day).sort(),['11','12'],'per person and day');
assert.deepEqual(staleOrderIds(A,day,['11','12','13','13','ADIC-1'],1001+PROOF_RENEW_AFTER_MS),['11','13'],'old or unknown only');
assert.deepEqual(staleOrderIds(B,day,['12'],1001),['12'],'another person needs their own verification');

const calls=[];let running=0,peak=0;
const port=status=>({invoke:async body=>{calls.push(body);peak=Math.max(peak,++running);await new Promise(r=>setTimeout(r,2));running--;if(status==='throw')throw Error('net');if(status===200)noteOrderProof(A,body.delivery_date,body.header_id);return {status,data:null};}});
const signal=new AbortController().signal,many=Array.from({length:20},(_,i)=>String(200+i));
assert.equal(await renewOrderProofs(port(200),A,day,many,signal),true);
assert.equal(calls.length,20);assert.ok(peak>1&&peak<=6,'bounded');
assert.deepEqual(calls[0],{header_id:'200',delivery_date:day,scope:'site'});
assert.equal(await renewOrderProofs(port(200),A,day,many,signal),true);assert.equal(calls.length,20,'a recent verification is not read again');
for(const status of [403,409])assert.equal(await renewOrderProofs(port(status),A,day,['300'],signal),true,'the server decides on a refused order');
for(const status of [429,502,503,'throw'])assert.equal(await renewOrderProofs(port(status),A,day,['301'],signal),false,'source unavailable');
const aborted=new AbortController();aborted.abort();const before=calls.length;
assert.equal(await renewOrderProofs(port(200),A,day,['302'],aborted.signal),false);assert.equal(calls.length,before);
console.log('F2_ORDER_PROOFS_PASS');

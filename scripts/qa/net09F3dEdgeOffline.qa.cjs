// Offline handler barriers. Sources are read from the audited Data commit; no network permitted.
const cp=require('node:child_process'),crypto=require('node:crypto'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const ref='55aea0dcd5d8784455a7cafaf1237f998b8be01e',get=p=>cp.execFileSync('git',['show',`${ref}:${p}`],{encoding:'utf8'}),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const transpile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
(async()=>{
 let role='net09_viewer',external=0,handler;
 const probe=get('supabase/functions/persist07-graph-delta-probe/index.ts');
 const fakeAuth={auth:{getUser:async()=>({data:{user:{id:'00000000-0000-4000-8000-000000000001'}},error:null})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{role,is_active:true},error:null})})})})};
 let env={SUPABASE_URL:'http://127.0.0.1',SUPABASE_ANON_KEY:'synthetic'};
 const fakeFetch=async()=>{external++;return new Response('',{status:503})};
 vm.runInNewContext(transpile(probe),{exports:{},require:(s)=>{if(s.startsWith('npm:@supabase/supabase-js'))return {createClient:()=>fakeAuth};throw Error('IMPORT')},Deno:{env:{get:k=>env[k]},serve:f=>{handler=f}},Request,Response,URL,URLSearchParams,AbortSignal,crypto:crypto.webcrypto,fetch:fakeFetch,Date},{timeout:5000});
 const req=()=>new Request('http://offline.invalid/',{headers:{Authorization:'Bearer synthetic'}});
 let r=await handler(req());assert.equal(r.status,403);assert.equal((await r.json()).status,'forbidden');assert.equal(external,0);
 role='administrator';r=await handler(req());assert.equal(r.status,500);assert.equal((await r.json()).status,'configuration_mismatch');assert.equal(external,0);
 console.log('PROBE viewer=403 external=0 admin_reaches_config PASS SHA256='+hash(probe));
 const entry=get('supabase/functions/persist07-sales-worker/index.ts'),src=get('supabase/functions/_shared/persist07SalesWorkerHttp.review.ts');let exports={};let calls=0;
 vm.runInNewContext(transpile(src),{exports,require:()=>({createSalesWorker:()=>{calls++;throw Error('UNEXPECTED')},createWorkerRpcAdapters:()=>{calls++;throw Error('UNEXPECTED')},createGraphPageAdapter:()=>{calls++;throw Error('UNEXPECTED')}}),Request,Response,URL,URLSearchParams,TextEncoder,TextDecoder,AbortSignal,crypto:crypto.webcrypto,fetch:()=>{calls++;throw Error('EXTERNAL')},Object},{timeout:5000});
 assert.match(entry,/Deno\.serve\(createWorkerHttpHandler/);let cfg={};let worker=exports.createWorkerHttpHandler({env:k=>cfg[k]??'',fetchFn:()=>{calls++;throw Error('EXTERNAL')}});
 const post=(key='')=>new Request('http://offline.invalid/',{method:'POST',headers:{'x-p07-worker-key':key},body:'{"list":"TBR_CLIENTES"}'});
 r=await worker(post());assert.equal(r.status,503);assert.equal((await r.json()).status,'worker_disabled');assert.equal(calls,0);
 cfg={PERSIST07_WORKER_ENABLED:'true',PERSIST07_WORKER_INVOKE_KEY:'synthetic-key-012345678901234567890123456789'};
 r=await worker(post('wrong-synthetic-key'));assert.equal(r.status,403);assert.equal((await r.json()).status,'forbidden');assert.equal(calls,0);
 r=await worker(post(cfg.PERSIST07_WORKER_INVOKE_KEY));assert.equal(r.status,503);assert.equal((await r.json()).status,'configuration_mismatch');assert.equal(calls,0);
 console.log('WORKER disabled=503 wrong_key=403 external=0 valid_key_reaches_config PASS ENTRY_SHA256='+hash(entry)+' HANDLER_SHA256='+hash(src));
})().catch(e=>{console.error(e);process.exitCode=1});

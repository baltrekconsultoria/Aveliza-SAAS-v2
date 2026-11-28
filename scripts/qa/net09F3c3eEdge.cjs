// Offline only. Código privado leído desde auditoría local, nunca copiado al repo.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync,spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),ts=require('typescript');
const audit=process.env.NET09_EDGE_AUDIT,port=process.env.NET09_EDGE_PORT;
if(!audit||!/^\d{2,5}$/.test(port??'')||process.env.NET09_EDGE_LOCAL!=='yes')throw Error('LOCAL_ONLY');
const psql='C:/Program Files/PostgreSQL/18/bin/psql.exe',r2Mode=process.env.NET09_EDGE_MODE==='r2';
const dbName=r2Mode?'net09_ro_disposable':'net09_f3c_disposable';
const viewer='00000000-0000-4000-8000-000000000001',admin=r2Mode?'00000000-0000-4000-8000-000000000005':'00000000-0000-4000-8000-000000000002';
const load='20000000-0000-4000-8000-000000000001',grant='21000000-0000-4000-8000-000000000001';
function query(q){try{return execFileSync(psql,['-X','--no-password','-h','127.0.0.1','-p',port,'-U','qa_ephemeral','-d',dbName,'-v','ON_ERROR_STOP=1','-Atq','-c',q],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}catch(e){const s=String(e.stderr??'');const code=s.match(/T2_[A-Z_]+/)?.[0];throw Error(code??'LOCAL_SQL_ERROR')}}
assert.equal(query("select current_database()||':'||coalesce(current_setting('net09.local_test',true),'')||':'||inet_server_addr()::text"),dbName+':yes:127.0.0.1/32');
if(!r2Mode){
function localSql(strings,...values){let q='';for(let i=0;i<strings.length;i++){q+=strings[i];if(i<values.length){assert.equal(typeof values[i],'string');q+="'"+values[i].replaceAll("'","''")+"'"}}return Promise.resolve(JSON.parse(query('select coalesce(json_agg(row_to_json(q)),\'[]\'::json) from ('+q+') q')))}
const auth={auth:{getUser:async token=>({data:{user:token==='synthetic-viewer'?{id:viewer}:token==='synthetic-admin'?{id:admin}:null},error:null})}};
let handler;const env={SUPABASE_URL:'http://127.0.0.1',SUPABASE_ANON_KEY:'synthetic',SUPABASE_DB_URL:'local-test-only',AVELIZA_T2_QA_ORIGINS:'https://qa.example.invalid'};
const dir=audit+'/t2-permissions/supabase/functions/t2-permissions/index.ts',source=fs.readFileSync(dir,'utf8');
assert.equal(crypto.createHash('sha256').update(source).digest('hex'),'fd98c59afa434179e4b77e9619385eba687f3e8520ae5127bd1d84010b5d720f');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const requireStub=(id)=>{if(id==='npm:@supabase/supabase-js@2.110.8')return {createClient:()=>auth};if(id==='npm:postgres@3.4.7')return {default:()=>localSql};throw Error('UNEXPECTED_IMPORT')};
vm.runInNewContext(js,{require:requireStub,exports:{},Deno:{env:{get:k=>env[k]},serve:f=>{handler=f}},Request,Response,TextEncoder,crypto:crypto.webcrypto,console:{error:()=>{}},URL},{timeout:5000});
assert.equal(typeof handler,'function');
const fingerprint=()=>query("select md5(coalesce((select string_agg(row_to_json(x)::text,',' order by x.id) from t2.action_grants x),'')||coalesce((select string_agg(row_to_json(x)::text,',' order by x.id) from t2.operational_duties x),'')||coalesce((select string_agg(row_to_json(x)::text,',' order by x.request_key) from t2.permission_operations x),'')||coalesce((select string_agg(row_to_json(x)::text,',' order by x.id) from t2.permission_audit_events x),''))");
async function req(token,operation,payload,request_key){const r=await handler(new Request('http://offline.invalid/',{method:'POST',headers:{Origin:'https://qa.example.invalid',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({operation,payload,...(request_key?{request_key}:{})})}));return {status:r.status,body:await r.json()}}
(async()=>{
 let before=fingerprint(),r=await req('synthetic-viewer','permission.check',{load_id:load,action_code:'load.create_next'});assert.equal(r.status,200);assert.equal(r.body.permitted,false);assert.deepEqual(Object.keys(r.body).sort(),['ok','permitted','request_id']);
 r=await req('synthetic-viewer','revoke.preview',{grant_id:grant,mode:'SUBTREE'});assert.equal(r.status,403);assert.equal(r.body.code,'T2_FORBIDDEN');assert.equal('result' in r.body,false);
 r=await req('synthetic-viewer','duty.assign',{profile_id:viewer,duty_code:'AUXILIAR'},'30000000-0000-4000-8000-000000000009');assert.equal(r.status,403);
 r=await req('synthetic-viewer','load.create_next',{},'30000000-0000-4000-8000-000000000001');assert.equal(r.status,403);assert.equal('result' in r.body,false);assert.equal(fingerprint(),before);
 r=await req('synthetic-admin','duty.assign',{profile_id:viewer,duty_code:'AUXILIAR'},'30000000-0000-4000-8000-000000000002');assert.equal(r.status,400);assert.equal(r.body.code,'T2_INVALID_SUBJECT');assert.equal(fingerprint(),before);
 r=await req('synthetic-admin','revoke.preview',{grant_id:grant,mode:'SUBTREE'});assert.equal(r.status,200);assert.equal(r.body.result.affected_count,1);
 r=await req('synthetic-admin','revoke',{grant_id:grant,mode:'SUBTREE',expected_count:1,reason:'synthetic'},'30000000-0000-4000-8000-000000000003');assert.equal(r.status,200);assert.equal(query("select count(*) from t2.action_grants where id='"+grant+"' and revoked_at is not null"),'1');
 console.log('F3C3E_T2_PERMISSIONS_EXACT_HANDLER_PG18_PASS');
 const healthPath=audit+'/r2-health/supabase/functions/r2-health/index.ts',healthSource=fs.readFileSync(healthPath,'utf8');
 assert.equal(crypto.createHash('sha256').update(healthSource).digest('hex'),'fb18ce93eb471a38ef044d894ec64a1684cdbcc066661c37db941a9b7d940885');
 let healthHandler,external=0;const healthJs=ts.transpileModule(healthSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const healthRequire=id=>{
  if(id==='npm:@supabase/supabase-js@2.110.8')return {createClient:()=>({auth:auth.auth,from:table=>{
   assert.equal(table,'profiles');return {select:()=>({eq:(_col,id)=>({maybeSingle:async()=>{
    assert.ok([viewer,admin].includes(id));const raw=query("select row_to_json(p) from (select role,is_active from public.profiles where id='"+id+"') p");return {data:raw?JSON.parse(raw):null,error:null};
   }})})};
  }})};
  if(id==='../_shared/r2Client.ts')return {R2ConfigurationError:class extends Error{},getR2Client:()=>{external++;return {bucketUrl:'https://r2.example.invalid',client:{fetch:async()=>{external++;return new Response(null,{status:200})}}}}};
  throw Error('UNEXPECTED_IMPORT');
 };
 vm.runInNewContext(healthJs,{require:healthRequire,exports:{},Deno:{env:{get:k=>env[k]},serve:f=>{healthHandler=f}},Request,Response,TextEncoder,crypto:crypto.webcrypto,performance,AbortSignal,DOMException,console:{log:()=>{}},URL},{timeout:5000});
 const healthReq=async token=>{const res=await healthHandler(new Request('http://offline.invalid/',{method:'GET',headers:{Authorization:'Bearer '+token}}));return {status:res.status,body:await res.json()}};
 let h=await healthReq('synthetic-viewer');assert.equal(h.status,403);assert.equal(h.body.status,'forbidden');assert.equal(external,0);
 h=await healthReq('synthetic-admin');assert.equal(h.status,200);assert.equal(h.body.status,'connected');assert.equal(external,2);
 console.log('F3C3E_R2_HEALTH_EXACT_HANDLER_PG18_PASS');
 // El canario se autentica con identidad sintética; cada consulta SQL corre
 // bajo el rol de canario real y transacción local READ ONLY. No hay conexión remota.
 query("create role aveliza_t2_canary_ro nologin; grant usage on schema public to aveliza_t2_canary_ro; grant select on public.profiles to aveliza_t2_canary_ro");
 for(const name of ['inventory_buckets','inventory_demands','inventory_arrivals','inventory_receipts','inventory_reservations','inventory_reservation_lines','inventory_returns','inventory_operation_receipts','inventory_audit_events'])query(`create table t2.${name}(id int); alter table t2.${name} enable row level security; alter table t2.${name} force row level security`);
 let canaryHandler,profileQueries=0;const pilotPath=audit+'/t2-inventory-pilot/supabase/functions/t2-inventory-pilot/';
 const pilotHandler=fs.readFileSync(pilotPath+'handler.ts','utf8'),pilotIndex=fs.readFileSync(pilotPath+'index.ts','utf8');
 assert.equal(crypto.createHash('sha256').update(pilotHandler).digest('hex'),'64995c8953f1f1d778f91697e7eaff3c7494f076fa06e12493a4f86f3d262c9f');
 assert.equal(crypto.createHash('sha256').update(pilotIndex).digest('hex'),'337b3b9201f00485e2ff0327ce7ea87fcaa0b892567d0afc57f961d99d296ed8');
 const transpile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const pilotExports={};vm.runInNewContext(transpile(pilotHandler),{exports:pilotExports,Request,Response,TextEncoder,crypto:crypto.webcrypto,URL},{timeout:5000});
 const canaryTx=async(strings,...values)=>{let q='';for(let i=0;i<strings.length;i++){q+=strings[i];if(i<values.length){assert.equal(typeof values[i],'string');q+="'"+values[i].replaceAll("'","''")+"'"}}
  if(/profiles\s+WHERE/i.test(q))profileQueries++;
  const statement=/^\s*set\s+local/i.test(q)?q:'select coalesce(json_agg(row_to_json(q)),\'[]\'::json) from ('+q+') q';
  const result=query('begin read only; set session authorization aveliza_t2_canary_ro; '+statement+'; rollback;');return result?JSON.parse(result):[];
 };
 const canarySql={begin:async(mode,fn)=>{assert.equal(mode,'read only');return fn(canaryTx)}};
 const pilotEnv={T2_INVENTORY_PILOT_PREFLIGHT_ENABLED:'true',T2_INVENTORY_PILOT_ADMIN_IDS:viewer+','+admin,T2_INVENTORY_PILOT_QA_ORIGINS:'https://qa.example.invalid',SUPABASE_URL:'http://127.0.0.1',SUPABASE_ANON_KEY:'synthetic',T2_INVENTORY_PILOT_DB_URL:'postgresql://aveliza_t2_canary_ro.tvwjtuotawpamkgtiote:synthetic@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full',T2_INVENTORY_PILOT_DB_CA:'-----BEGIN CERTIFICATE-----\nsynthetic\n-----END CERTIFICATE-----'};
 const pilotRequire=id=>{if(id==='npm:@supabase/supabase-js@2.110.8')return {createClient:()=>auth};if(id==='npm:postgres@3.4.7')return {default:()=>canarySql};if(id==='./handler.ts')return pilotExports;throw Error('UNEXPECTED_IMPORT')};
 vm.runInNewContext(transpile(pilotIndex),{require:pilotRequire,exports:{},Deno:{env:{get:k=>pilotEnv[k]},serve:f=>{canaryHandler=f}},Request,Response,TextEncoder,crypto:crypto.webcrypto,URL,console:{error:()=>{}}},{timeout:5000});
 const canaryReq=async token=>{const res=await canaryHandler(new Request('http://offline.invalid/',{method:'POST',headers:{Origin:'https://qa.example.invalid',Authorization:'Bearer '+token},body:JSON.stringify({operation:'preflight'})}));return {status:res.status,body:await res.json()}};
 let c=await canaryReq('synthetic-viewer');assert.equal(c.status,403);assert.equal(c.body.code,'FORBIDDEN');assert.equal(profileQueries,1);assert.equal('schema_present' in c.body,false);
 c=await canaryReq('synthetic-admin');assert.equal(c.status,200);assert.equal(c.body.code,'PREFLIGHT_ONLY');assert.equal(profileQueries,2);
 console.log('F3C3E_T2_INVENTORY_PILOT_EXACT_HANDLER_PG18_PASS');
 const denoEnv={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,DENO_DIR:process.cwd()+'/dist/deno-f3c3e',NET09_EDGE_LOCAL:'yes'};
 const p06=spawnSync('deno',['run','--no-prompt','--deny-net','--allow-read','--allow-env','scripts/qa/net09F3c3eP06.ts',audit+'/persist06-qa/supabase/functions/persist06-qa/index.js'],{env:denoEnv,encoding:'utf8'});
 assert.equal(p06.status,0,'P06_BUNDLE_RUN_FAILED');assert.ok(p06.stdout.includes('F3C3E_P06_EXACT_BUNDLE_WRITE_DISABLED_PASS'));console.log('F3C3E_P06_EXACT_BUNDLE_WRITE_DISABLED_PASS');
})().catch(e=>{console.error('F3C3E_T2_PERMISSIONS_FAIL',e.message);process.exitCode=1});
} else {
 const sha=s=>crypto.createHash('sha256').update(s).digest('hex');let remote=0,privileged=0;
 const driver='00000000-0000-4000-8000-000000000010';
 const oid='31000000-0000-4000-8000-000000000001',other=crypto.createHash('md5').update('driver-file').digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
 const oldLog=crypto.createHash('md5').update('old-log').digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
 const oldFile=crypto.createHash('md5').update('old-file').digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
 const sqlAs=(id,sql)=>query("set session authorization authenticator; set role authenticated; set request.jwt.claims = '{\"sub\":\""+id+"\"}'; "+sql);
 const userFor=t=>t==='synthetic-viewer'?viewer:t==='synthetic-admin'?admin:t==='synthetic-driver'?driver:null;
 const fakeClient=(url,key,opts)=>{
  assert.equal(url,'http://127.0.0.1');if(key==='synthetic-service'){privileged++;throw Error('UNEXPECTED_PRIVILEGED_CLIENT')}
  const id=userFor(opts?.global?.headers?.Authorization?.slice(7));
  return {auth:{getUser:async token=>({data:{user:userFor(token)?{id:userFor(token)}:null},error:null})},
   rpc:async(name,args)=>{assert.ok(id);let result;if(name==='file_asset_can_upload') result=sqlAs(id,"select public.file_asset_can_upload('"+args.p_entity_type+"','"+args.p_entity_id+"')");else if(name==='file_asset_can_finalize')result=sqlAs(id,"select public.file_asset_can_finalize('"+args.p_file_id+"')");else throw Error('UNEXPECTED_RPC');return {data:result,error:null}},
   from:table=>{assert.equal(table,'file_assets');let selectedId;return {select:()=>{const chain={eq:(col,value)=>{if(col==='id')selectedId=value;return chain},maybeSingle:async()=>{assert.ok([oid,other].includes(selectedId));const raw=sqlAs(id,"select row_to_json(x) from (select * from public.file_assets where id='"+selectedId+"' and status='ready') x");return {data:raw?JSON.parse(raw):null,error:null}}};return chain}}}
  };
 };
 const mocks={EXPECTED_BUCKET_NAME:'synthetic-bucket',R2ConfigurationError:class extends Error{},getR2Client:()=>{remote++;return {bucketName:'synthetic-bucket',bucketUrl:'https://r2.example.invalid',client:{fetch:()=>{remote++;throw Error('R2_SHOULD_NOT_RUN')}}}},createPresignedGetUrl:async()=>{remote++;return {url:'https://r2.example.invalid/signed',expiresIn:60}},createPresignedPutUrl:async()=>{remote++;throw Error('R2_SHOULD_NOT_RUN')}};
 function loadHandler(name,hash){const path=audit+'/'+name+'/supabase/functions/'+name+'/index.ts',src=fs.readFileSync(path,'utf8');assert.equal(sha(src),hash);const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;let handler;
  const requireStub=id=>{if(id==='npm:@supabase/supabase-js@2.110.8')return {createClient:fakeClient};if(id==='../_shared/r2Client.ts')return mocks;throw Error('UNEXPECTED_IMPORT')};
  const env={SUPABASE_URL:'http://127.0.0.1',SUPABASE_ANON_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service'};
  vm.runInNewContext(js,{require:requireStub,exports:{},Deno:{env:{get:k=>env[k]},serve:f=>{handler=f}},Request,Response,TextEncoder,Uint8Array,crypto:crypto.webcrypto,performance,AbortSignal,DOMException,console:{log:()=>{},error:()=>{}},URL},{timeout:5000});return handler;
 }
 const handlers={access:loadHandler('r2-access','40ce53e338e58c7d72578ebc637fcc515e3c66377d58d93a77ee1dab82d3b9b8'),init:loadHandler('r2-upload-init','b1e5738dd0919f47aaea47a4b4fe9f819be703af693401deaf9bfa02c0416fc9'),finalize:loadHandler('r2-upload-finalize','e48e76d5892734db7964fe0d840bab6977965a49747c53aaba9e660b8e010b8a')};
 const req=async(h,token,body)=>{const r=await h(new Request('http://offline.invalid',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()}};
 (async()=>{
  const before=query("select md5(coalesce(string_agg(row_to_json(x)::text,',' order by x.id),'')) from public.file_assets x");
  for(const file_id of [oid,other]){const r=await req(handlers.access,'synthetic-viewer',{file_id});assert.equal(r.status,404);assert.equal(r.body.status,'evidence_not_found');assert.equal(remote,0);assert.equal(privileged,0)}
  let r=await req(handlers.init,'synthetic-viewer',{entity_type:'mileage_fuel_log',entity_id:oldLog,purpose:'odometer',mime_type:'image/png',declared_size_bytes:10,original_filename:null});assert.equal(r.status,403);assert.equal(remote,0);assert.equal(privileged,0);
  r=await req(handlers.finalize,'synthetic-viewer',{file_id:oldFile});assert.equal(r.status,403);assert.equal(remote,0);assert.equal(privileged,0);
  assert.equal(query("select md5(coalesce(string_agg(row_to_json(x)::text,',' order by x.id),'')) from public.file_assets x"),before);
  r=await req(handlers.access,'synthetic-admin',{file_id:oid});assert.equal(r.status,200);assert.equal(remote,2);assert.equal(privileged,0);
  console.log('F3C3E_R2_ACCESS_INIT_FINALIZE_PG18_PASS');
 })().catch(e=>{console.error('F3C3E_R2_HANDLERS_FAIL',e.message);process.exitCode=1});
}

// Offline only. Código privado leído desde auditoría local, nunca copiado al repo.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync,spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),ts=require('typescript');
const audit=process.env.NET09_EDGE_AUDIT,port=process.env.NET09_EDGE_PORT;
if(!audit||!/^\d{2,5}$/.test(port??'')||process.env.NET09_EDGE_LOCAL!=='yes')throw Error('LOCAL_ONLY');
const psql='C:/Program Files/PostgreSQL/18/bin/psql.exe',r2Mode=process.env.NET09_EDGE_MODE==='r2';
const report=message=>console.log(process.env.NET09_DOCKER_PG17==='yes'?message.replaceAll('PG18','PG17'):message);
const dbName=r2Mode?'net09_ro_disposable':'net09_f3c_disposable';
const viewer='00000000-0000-4000-8000-000000000001',admin=r2Mode?'00000000-0000-4000-8000-000000000005':'00000000-0000-4000-8000-000000000002';
const load='20000000-0000-4000-8000-000000000001',grant='21000000-0000-4000-8000-000000000001';
function query(q){try{return execFileSync(psql,['-X','--no-password','-h','127.0.0.1','-p',port,'-U','qa_ephemeral','-d',dbName,'-v','ON_ERROR_STOP=1','-Atq','-c',q],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}catch(e){const s=String(e.stderr??'');const code=s.match(/T2_[A-Z_]+/)?.[0];throw Error(code??'LOCAL_SQL_ERROR')}}
const localIdentity=query("select current_database()||':'||coalesce(current_setting('net09.local_test',true),'')||':'||inet_server_addr()::text");
if(process.env.NET09_DOCKER_PG17==='yes'){
 assert.ok(localIdentity.startsWith(dbName+':yes:'));assert.equal(query("select current_setting('server_version_num')::int between 170000 and 179999"),'t');
}else assert.equal(localIdentity,dbName+':yes:127.0.0.1/32');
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
 report('F3C3E_T2_PERMISSIONS_EXACT_HANDLER_PG18_PASS');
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
 report('F3C3E_R2_HEALTH_EXACT_HANDLER_PG18_PASS');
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
 report('F3C3E_T2_INVENTORY_PILOT_EXACT_HANDLER_PG18_PASS');
 const qaPath=audit+'/warehouse-t2-sharepoint-qa-read/supabase/functions/warehouse-t2-sharepoint-qa-read/';
 const qaSrc=fs.readFileSync(qaPath+'handler.ts','utf8'),qaIndex=fs.readFileSync(qaPath+'index.ts','utf8');
 assert.equal(crypto.createHash('sha256').update(qaSrc).digest('hex'),'b7e10ea455296f18d9179f91c2754acd0aafe39f71476b9f969e9ba2392b5dc4');
 assert.equal(crypto.createHash('sha256').update(qaIndex).digest('hex'),'7e61fe71be49578e459c0febd41c6ad128bdfbdf5a2bb40d917b20bba991a409');
 let qaHandler,graphCalls=0,profileReads=0;
 const qaEnv={WAREHOUSE_T2_QA_ALLOWED_ORIGIN:'https://qa.example.invalid',SUPABASE_URL:'http://127.0.0.1',SUPABASE_ANON_KEY:'synthetic',WAREHOUSE_T2_QA_ALLOWED_USER_IDS:viewer+','+admin,WAREHOUSE_T2_QA_HEADER_ITEM_IDS:'1',WAREHOUSE_T2_QA_HEADER_LIST_ID:'10000000-0000-4000-8000-000000000001',WAREHOUSE_T2_QA_HEADER_TITLE_COLUMN_ID:'10000000-0000-4000-8000-000000000002',WAREHOUSE_T2_QA_DETAIL_LIST_ID:'10000000-0000-4000-8000-000000000003',WAREHOUSE_T2_QA_DETAIL_TITLE_COLUMN_ID:'10000000-0000-4000-8000-000000000004',WAREHOUSE_T2_MS_SITE_ID:'synthetic',WAREHOUSE_T2_MS_TENANT_ID:'10000000-0000-4000-8000-000000000005',WAREHOUSE_T2_MS_CLIENT_ID:'10000000-0000-4000-8000-000000000006',WAREHOUSE_T2_MS_CLIENT_SECRET:'synthetic'};
 const fakeFetch=async(url,init)=>{const u=new URL(url);const token=init.headers.Authorization?.slice(7);const id=token==='synthetic-viewer'?viewer:token==='synthetic-admin'?admin:null;
  if(u.origin==='http://127.0.0.1'&&u.pathname==='/auth/v1/user')return new Response(JSON.stringify({id,role:'authenticated',is_anonymous:false}),{status:id?200:401});
  if(u.origin==='http://127.0.0.1'&&u.pathname==='/rest/v1/profiles'){profileReads++;assert.ok(id);const raw=query("select row_to_json(p) from (select role,is_active from public.profiles where id='"+id+"') p");return new Response('['+raw+']',{status:200})}
  graphCalls++;assert.equal(u.origin,'https://login.microsoftonline.com');return new Response('{}',{status:400});
 };
 const qaRequire=id=>{if(id.includes('warehouseT2SalesRecordAdapter')||id.includes('warehouseT2SalesOrderMapping'))return {};if(id.includes('warehouseT2SharePointSpike'))return {WAREHOUSE_T2_GRAPH_ORIGIN:'https://graph.microsoft.com',WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS:5000,classifyMicrosoftHttpStatus:()=>{throw Error('OUT_OF_SCOPE')},classifyMicrosoftRequestFailure:()=>{throw Error('OUT_OF_SCOPE')}};throw Error('UNEXPECTED_IMPORT')};
 const qaExports={};const qaContext={require:qaRequire,exports:qaExports,Request,Response,Headers,TextEncoder,crypto:crypto.webcrypto,URL,URLSearchParams,AbortSignal,DOMException,performance,fetch:fakeFetch,console:{error:()=>{}}};
 vm.runInNewContext(transpile(qaSrc),qaContext,{timeout:5000});
 vm.runInNewContext(transpile(qaIndex),{...qaContext,exports:{},require:id=>{if(id==='./handler.ts')return qaExports;throw Error('UNEXPECTED_IMPORT')},Deno:{env:{get:k=>qaEnv[k]},serve:f=>{qaHandler=f}}},{timeout:5000});
 const qaReq=async token=>{const res=await qaHandler(new Request('http://offline.invalid/',{method:'GET',headers:{Origin:'https://qa.example.invalid',Authorization:'Bearer '+token}}));return {status:res.status,body:await res.json()}};
 let q=await qaReq('synthetic-viewer');assert.equal(q.status,403);assert.equal(q.body.code,'forbidden');assert.equal(profileReads,1);assert.equal(graphCalls,0);
 q=await qaReq('synthetic-admin');assert.equal(q.status,503);assert.equal(profileReads,2);assert.equal(graphCalls,1);
 report('F3C3E_SHAREPOINT_QA_READ_EXACT_HANDLER_PG18_PASS');
 // La entrada spike se recuperó byte por byte; las dependencias de Graph y
 // administración se sustituyen solo después del gate por espías inertes.
 let adminEffects=0;const adminClient=(url,key)=>{
  if(key==='synthetic-service')return {auth:{admin:{inviteUserByEmail:async()=>{adminEffects++;return {data:null,error:{message:'synthetic'}}}}}};
  return {auth:auth.auth,from:table=>{assert.equal(table,'profiles');return {select:()=>({eq:(_column,id)=>({maybeSingle:async()=>{
   assert.ok([viewer,admin].includes(id));const raw=query("select row_to_json(p) from (select role,is_active from public.profiles where id='"+id+"') p");return {data:raw?JSON.parse(raw):null,error:null};
  }})})};}};
 };
 const adminEnv={SUPABASE_URL:'http://127.0.0.1',SUPABASE_ANON_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',AVELIZA_APP_URL:'https://qa.example.invalid'};
 const inviteSrc=fs.readFileSync('supabase/functions/admin-invite-user/index.ts','utf8').replace(/\r\n/g,'\n');
 assert.equal(crypto.createHash('sha256').update(inviteSrc).digest('hex'),'75532e8f327beabfedc2fa05e8beab2da65926f815f43754a11e5f2d34d10687');
 let inviteHandler;vm.runInNewContext(transpile(inviteSrc),{require:id=>{assert.equal(id,'npm:@supabase/supabase-js@2');return {createClient:adminClient}},exports:{},Deno:{env:{get:k=>adminEnv[k]},serve:f=>{inviteHandler=f}},Request,Response,crypto:crypto.webcrypto,URL},{timeout:5000});
 const inviteReq=async token=>inviteHandler(new Request('http://offline.invalid/',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({email:'synthetic@example.invalid',displayName:'Synthetic',role:'buyer'})}));
 assert.equal((await inviteReq('synthetic-viewer')).status,403);assert.equal(adminEffects,0);assert.equal((await inviteReq('synthetic-admin')).status,500);assert.equal(adminEffects,1);
 report('F3C3E_ADMIN_INVITE_NORMALIZED_MATCH_PG18_PASS');
 const privateHandoff=process.env.NET09_EDGE_HANDOFF;if(!privateHandoff)throw Error('PRIVATE_HANDOFF_REQUIRED');
 const driverSrc=fs.readFileSync(privateHandoff+'/edge/admin-create-driver-user/index.ts','utf8');assert.equal(crypto.createHash('sha256').update(driverSrc).digest('hex'),'94f4acc346fcd59c73c6ebf0012daa79f2996f0ea0d12a838c2b2ba947e158a9');
 let driverHandler,driverEffects=0;const driverClient=(url,key,opts)=>key==='synthetic-service'?{auth:{admin:{createUser:async()=>{driverEffects++;return {data:{user:null},error:null}},listUsers:async()=>{driverEffects++;throw Error('FORBIDDEN_EFFECT')},updateUserById:async()=>{driverEffects++;throw Error('FORBIDDEN_EFFECT')}}}}:adminClient(url,key,opts);
 vm.runInNewContext(transpile(driverSrc),{require:id=>{assert.equal(id,'npm:@supabase/supabase-js@2');return {createClient:driverClient}},exports:{},Deno:{env:{get:k=>adminEnv[k]},serve:f=>{driverHandler=f}},Request,Response,crypto:crypto.webcrypto,URL},{timeout:5000});
 const driverReq=async token=>driverHandler(new Request('http://offline.invalid/',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({email:'synthetic@example.invalid',displayName:'Synthetic',password:'Synthetic-Password-42!',driverDocumentNumber:'SYNTHETIC'})}));
 assert.equal((await driverReq('synthetic-viewer')).status,403);assert.equal(driverEffects,0);assert.equal((await driverReq('synthetic-admin')).status,500);assert.equal(driverEffects,1);
 report('F3C3E_CREATE_DRIVER_EXACT_HANDLER_PG18_PASS');
 const metaPath=privateHandoff+'/edge/warehouse-t2-sharepoint-metadata-qa/';const metaHandlerSrc=fs.readFileSync(metaPath+'handler.ts','utf8'),metaAppSrc=fs.readFileSync(metaPath+'app.ts','utf8'),metaIndexSrc=fs.readFileSync(metaPath+'index.ts','utf8');
 for(const [src,hash] of [[metaHandlerSrc,'d1e32361b3e8eaf0171faea204b83eb6daa8232897248adaa2782d09a8c01522'],[metaAppSrc,'93e58652f4ba01f42c1c793f00022bb56d598c486a195e7af05ef61d2f052e95'],[metaIndexSrc,'b19b8207f7e6e97abf67e8348b03c5d2cab20ac23c939256a694d006bf10cd3c']])assert.equal(crypto.createHash('sha256').update(src).digest('hex'),hash);
 let metaHandler,metaEffects=0;const metaFetch=async()=>{metaEffects++;return new Response('{}',{status:400})};
 const metaEnv={...adminEnv,WAREHOUSE_T2_MS_TENANT_ID:'synthetic',WAREHOUSE_T2_MS_CLIENT_ID:'synthetic',WAREHOUSE_T2_MS_CLIENT_SECRET:'synthetic',WAREHOUSE_T2_MS_SITE_ID:'synthetic'};
 const metaCtx={Request,Response,Headers,URL,URLSearchParams,AbortController,AbortSignal,performance,crypto:crypto.webcrypto,setTimeout,clearTimeout};
 const metaExports={};vm.runInNewContext(transpile(metaHandlerSrc),{...metaCtx,exports:metaExports},{timeout:5000});
 const metaApp={};vm.runInNewContext(transpile(metaAppSrc),{...metaCtx,exports:metaApp,require:id=>{if(id==='supabase')return {createClient:adminClient};if(id==='./handler.ts')return metaExports;throw Error('UNEXPECTED_IMPORT')}},{timeout:5000});
 vm.runInNewContext(transpile(metaIndexSrc),{...metaCtx,exports:{},require:id=>{assert.equal(id,'./app.ts');return metaApp},fetch:metaFetch,Deno:{env:{get:k=>metaEnv[k]},serve:f=>{metaHandler=f}}},{timeout:5000});
 const metaReq=async token=>metaHandler(new Request('http://offline.invalid/',{method:'GET',headers:{Authorization:'Bearer '+token}}));
 assert.equal((await metaReq('synthetic-viewer')).status,403);assert.equal(metaEffects,0);assert.equal((await metaReq('synthetic-admin')).status,502);assert.equal(metaEffects,1);
 report('F3C3E_METADATA_QA_EXACT_HANDLER_PG18_PASS');
 let spikeHandler,spikeCalls=0;const spikeSrc=fs.readFileSync(audit+'/warehouse-t2-sharepoint-spike/supabase/functions/warehouse-t2-sharepoint-spike/index.ts','utf8');
 assert.equal(crypto.createHash('sha256').update(spikeSrc).digest('hex'),'353bba75a5b264c9536aab3f89ac27f84afa13d064bca56cadb772408dbb96a7');
 const spikeRequire=id=>{if(id==='npm:@supabase/supabase-js@2.110.8')return {createClient:adminClient};if(id.includes('warehouseT2SharePointSpike'))return {readWarehouseT2SharePointSpikeConfig:()=>({tenantId:'synthetic',clientId:'synthetic',clientSecret:'synthetic'}),WAREHOUSE_T2_GRAPH_TOTAL_BUDGET_MS:10000,WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS:1000,WarehouseT2GraphReadError:class extends Error{},WarehouseT2SharePointSpikeConfigurationError:class extends Error{},classifyMicrosoftRequestFailure:()=> 'unexpected'};if(id.includes('warehouseT2SharePointSalesOrderAdapter'))return {};if(id.includes('mappingDiagnostic'))return {emptyMappingMetrics:()=>({orders:0,issues:0,issue_counts:{}})};throw Error('UNEXPECTED_IMPORT')};
 vm.runInNewContext(transpile(spikeSrc),{require:spikeRequire,exports:{},Deno:{env:{get:k=>adminEnv[k]},serve:f=>{spikeHandler=f}},Request,Response,crypto:crypto.webcrypto,URL,URLSearchParams,AbortSignal,DOMException,performance,console:{log:()=>{}},fetch:async()=>{spikeCalls++;return new Response('{}',{status:400})}},{timeout:5000});
 const spikeReq=async token=>spikeHandler(new Request('http://offline.invalid/',{method:'GET',headers:{Authorization:'Bearer '+token}}));
 assert.equal((await spikeReq('synthetic-viewer')).status,403);assert.equal(spikeCalls,0);assert.equal((await spikeReq('synthetic-admin')).status,500);assert.equal(spikeCalls,1);
 report('F3C3E_SHAREPOINT_SPIKE_EXACT_ENTRY_PG18_PASS');
 // Cobertura parcial A3: el handler y firmador desplegados son reales, así
 // como hosted_session_eligible. execute_training_command no está disponible;
 // no se afirma que se haya ejecutado ni se simula su lógica de autorización.
 const synthPath=audit+'/t2-inventory-synthetic-pilot/supabase/functions/t2-inventory-synthetic-pilot/';
 const synthSrc=fs.readFileSync(synthPath+'handler.ts','utf8'),signSrc=fs.readFileSync(synthPath+'assertion.ts','utf8'),adapterSrc=fs.readFileSync(synthPath+'adapter.ts','utf8');
 for(const [src,hash] of [[synthSrc,'6c1e5d41c09d8d55171bf47f257b6658caf6371e75fd156d864cd77579ca90d7'],[signSrc,'6a468c28aa890f0ebac3b9326e39109af00e9ae7f6ebfe0c495aed2feb242be9'],[adapterSrc,'8fc671b8b22d78fbcdabdc70a338ca4baa4cf14185d32fe9fac3ef9a402cc075']])assert.equal(crypto.createHash('sha256').update(src).digest('hex'),hash);
 const makeExports=src=>{const e={};vm.runInNewContext(transpile(src),{exports:e,crypto:crypto.webcrypto,TextEncoder,TextDecoder,Uint8Array,URL,Request,Response},{timeout:5000});return e};
 const synth=makeExports(synthSrc),signer=makeExports(signSrc),adapter=makeExports(adapterSrc);
 const verifierFile=fs.readFileSync('docs/f2/net09-ro/f3c2_training_verifier.sql','utf8');const vStart=verifierFile.indexOf('create function t2_inventory_qa.hosted_session_eligible('),vEnd=verifierFile.indexOf('$function$;',vStart);
 assert.ok(vStart>=0&&vEnd>vStart);query('create role aveliza_t2_pilot_rw nologin; create schema auth; create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz); create schema t2_inventory_qa; '+verifierFile.slice(vStart,vEnd+'$function$;'.length)+'; grant usage on schema t2_inventory_qa to aveliza_t2_pilot_rw; grant execute on function t2_inventory_qa.hosted_session_eligible(uuid,uuid) to aveliza_t2_pilot_rw');
 const sid1='90000000-0000-4000-8000-000000000001',sid2='90000000-0000-4000-8000-000000000002';query(`insert into auth.sessions values ('${sid1}','${viewer}',null),('${sid2}','${admin}',null)`);
 let signed=0,verifications=0;const key='ab'.repeat(32),issuer='https://tvwjtuotawpamkgtiote.supabase.co/auth/v1';
 const synthHandler=synth.createHandler({enabled:true,allowedActors:new Set([viewer,admin]),allowedOrigins:new Set(['https://qa.example.invalid']),authenticate:async token=>{const actor=token==='synthetic-viewer'?viewer:admin,session=actor===viewer?sid1:sid2;return adapter.verifiedIdentity({id:actor,is_anonymous:false},{sub:actor,role:'authenticated',iss:issuer,aud:'authenticated',exp:Math.floor(Date.now()/1000)+120,session_id:session})},execute:async(id,cmd)=>{
  const body=JSON.stringify(cmd.payload),sig=await signer.signTrainingCommand(key,id.actor,id.session,cmd.operation,body,cmd.request_key);signed++;
  const msg=[id.actor,id.session,cmd.operation,cmd.request_key,String(sig.expiry),body].join(':');assert.equal(sig.signature,crypto.createHmac('sha256',Buffer.from(key,'hex')).update(msg).digest('hex'));
  const eligible=query(`set session authorization aveliza_t2_pilot_rw; select t2_inventory_qa.hosted_session_eligible('${id.actor}','${id.session}')`)==='t';verifications++;
  if(!eligible)return false;
  // Solo control del adaptador; no ejecuta execute_training_command.
  return cmd.operation==='READ'?{snapshot:{synthetic:true}}:true;
 }});
 const synthReq=async(token,operation)=>{const res=await synthHandler(new Request('http://offline.invalid',{method:'POST',headers:{Origin:'https://qa.example.invalid',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({operation,request_key:'50000000-0000-4000-8000-000000000001',payload:{}})}));return {status:res.status,body:await res.json()}};
 const synthBefore=fingerprint();let x=await synthReq('synthetic-viewer','READ');assert.equal(x.status,403);assert.equal('snapshot' in x.body,false);x=await synthReq('synthetic-viewer','ARRIVAL');assert.equal(x.status,403);assert.equal('snapshot' in x.body,false);assert.equal(signed,2);assert.equal(verifications,2);assert.equal(fingerprint(),synthBefore);
 x=await synthReq('synthetic-admin','READ');assert.equal(x.status,200);assert.equal(signed,3);assert.equal(verifications,3);
 report('F3C3E_SYNTHETIC_PILOT_HANDLER_VERIFIER_PARTIAL_PG18_PASS');
 await require('./net09F3c3ePilot.cjs')({query,psql,port,viewer,admin,synth,signer,adapter,fingerprint});
 await require('./net09F3c3eP06Fixture.cjs')({query,viewer,admin});
 const p06Before=query("select (select count(*) from persist06_cloud_gate.actor_bindings)||':'||(select count(*) from persist06_cloud_gate.admissions)||':'||(select count(*) from persist06_cloud_ops.loads)||':'||(select count(*) from persist06_cloud_ops.grants)");
 const denoEnv={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,DENO_DIR:process.cwd()+'/dist/deno-f3c3e',NET09_EDGE_LOCAL:'yes',P06_LOCAL_GATEWAY:'yes',P06_PORT:port};
 const p06=spawnSync('deno',['run','--no-prompt','--deny-net','--allow-read','--allow-write','--allow-env','--allow-run=C:/Program Files/PostgreSQL/18/bin/psql.exe','scripts/qa/net09F3c3eP06.ts',audit+'/persist06-qa/supabase/functions/persist06-qa/index.js'],{env:denoEnv,encoding:'utf8'});
 if(p06.status!==0){for(const line of String(p06.stderr).split('\n'))if(/^P06_(SQL_STAGE|POSITIVE_STAGE) /.test(line))console.error(line);console.error('P06_LOCAL_STAGE',String(p06.stderr).match(/Error: [A-Z0-9_]+/)?.[0]??'FAILED')}
 assert.equal(p06.status,0,'P06_BUNDLE_RUN_FAILED');assert.ok(p06.stdout.includes('F3C3E_P06_EXACT_BUNDLE_WRITE_DISABLED_PASS'));assert.ok(p06.stdout.includes('F3C3E_P06_BUNDLE_REAL_GATEWAY_PG18_PASS'));
 assert.equal(query("select (select count(*) from persist06_cloud_gate.actor_bindings)||':'||(select count(*) from persist06_cloud_gate.admissions)||':'||(select count(*) from persist06_cloud_ops.loads)||':'||(select count(*) from persist06_cloud_ops.grants)"),p06Before);
 report('F3C3E_P06_EXACT_BUNDLE_WRITE_DISABLED_PASS');report('F3C3E_P06_BUNDLE_REAL_GATEWAY_PG18_PASS');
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
  report('F3C3E_R2_ACCESS_INIT_FINALIZE_PG18_PASS');
 })().catch(e=>{console.error('F3C3E_R2_HANDLERS_FAIL',e.message);process.exitCode=1});
}

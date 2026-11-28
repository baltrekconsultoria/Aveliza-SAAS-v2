// El bundle exacto permanece fuera de Git. Ejecutar con --deny-net y valores sintéticos.
const bundle=Deno.args[0];if(!bundle||Deno.env.get('NET09_EDGE_LOCAL')!=='yes')throw Error('LOCAL_ONLY');
const bytes=await Deno.readFile(bundle);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
if(hash!=='10be430c3be9eff67a31fc83a7400f98a288aae4ab43920ec93cfde5783008d3')throw Error('P06_HASH');
const env:Record<string,string>={P06_QA_READ_ENABLED:'1',P06_QA_WRITE_ENABLED:'1',P06_QA_PROJECT_URL:'https://tvwjtuotawpamkgtiote.supabase.co',P06_QA_ORIGINS:'https://qa.example.invalid',P06_QA_RO_DB_URL:'postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:synthetic@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full',P06_QA_DB_CA_PEM:'-----BEGIN CERTIFICATE-----\nQUJDRA==\n-----END CERTIFICATE-----',P06_QA_RO_HMAC_HEX:'11'.repeat(32),P06_QA_PUBLISHABLE_KEY:'sb_publishable_synthetic'};
for(const [k,v] of Object.entries(env))Deno.env.set(k,v);
let handler:((r:Request)=>Promise<Response>)|undefined;
// Deno.serve se intercepta; no se abre puerto ni se llama una función remota.
(Deno as unknown as {serve:unknown}).serve=(h:typeof handler)=>{handler=h};
const active=Deno.env.get('P06_LOCAL_GATEWAY')==='yes';let temp:string|undefined,gatewayCalls=0,toggleRole:((role:string)=>Promise<void>)|undefined;
const viewer='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002',sid1='90000000-0000-4000-8000-000000000001',sid2='90000000-0000-4000-8000-000000000002';
const encode=(x:unknown)=>btoa(JSON.stringify(x)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const token=(sub:string,session_id:string)=>encode({alg:'synthetic'})+'.'+encode({sub,session_id,iss:env.P06_QA_PROJECT_URL+'/auth/v1',aud:'authenticated',role:'authenticated',is_anonymous:false,exp:Math.floor(Date.now()/1000)+120})+'.synthetic';
const vt=token(viewer,sid1),at=token(admin,sid2);
if(active){
 const port=Deno.env.get('P06_PORT');if(!/^\d{2,5}$/.test(port??''))throw Error('P06_LOCAL_PORT');
 (globalThis as any).__p06GetUser=async(t:string)=>({data:{user:t===vt?{id:viewer,is_anonymous:false}:t===at?{id:admin,is_anonymous:false}:null},error:null});
 const psql='C:/Program Files/PostgreSQL/18/bin/psql.exe';
 const run=async(sql:string)=>{const result=await new Deno.Command(psql,{args:['-X','--no-password','-h','127.0.0.1','-p',port!,'-U','qa_ephemeral','-d','net09_f3c_disposable','-v','ON_ERROR_STOP=1','-Atq','-c',sql],stdout:'piped',stderr:'piped'}).output();if(!result.success){const err=new TextDecoder().decode(result.stderr);const message=err.match(/ERROR:\s*([^\r\n]+)/)?.[1],context=err.match(/CONTEXT:\s*([^\r\n]+)/)?.[1];console.error('P06_SQL_STAGE',message??'ERROR',context??'');throw Error('P06_LOCAL_SQL')}return new TextDecoder().decode(result.stdout).trim()};
 toggleRole=async(role:string)=>{if(!['administrator','net09_viewer'].includes(role))throw Error('P06_ROLE_TEST');await run("update public.profiles set role='"+role+"' where id='"+viewer+"'")};
 (globalThis as any).__p06Transaction=async(fn:any)=>fn(async(statement:string,parameters:unknown[])=>{
  if(statement.startsWith('set local statement_timeout'))return [];
  let select:string;
  if(statement.includes('current_user as effective_role'))select="select current_user as effective_role,session_user as login_role,current_setting('transaction_read_only') as read_only";
  else if(statement.includes('persist06_cloud_gate.invoke(')){gatewayCalls++;select=statement.replace(/\$(\d+)/g,(_m,n)=>"'"+String(parameters[Number(n)-1]).replaceAll("'","''")+"'")}
  else throw Error('P06_UNEXPECTED_SQL');
  const out=await run("begin read only; set session authorization aveliza_p06_cloud_ro; select row_to_json(q) from ("+select+") q; commit;");return [JSON.parse(out)];
 });
 let text=new TextDecoder().decode(bytes);const auth='createProjectAuth(PROJECT2, get2("P06_QA_PUBLISHABLE_KEY"))',transport='prepareHostedSqlTransport({ enabled: true, url: read.url, ca: read.ca })';
 if(text.split(auth).length!==2||text.split(transport).length!==2)throw Error('P06_ADAPTATION_DRIFT');
 text=text.replace(auth,'({issuer:PROJECT2+"/auth/v1",authenticate:createHostedAuthVerifier(globalThis.__p06GetUser)})').replace(transport,'createHostedSqlPort({enabled:true,transaction:globalThis.__p06Transaction})');
 temp=await Deno.makeTempFile({suffix:'.mjs'});await Deno.writeTextFile(temp,text);
}
try {
const modulePath=temp??bundle;
await import(new URL('file:///'+modulePath.replaceAll('\\','/')).href);
if(!handler)throw Error('P06_HANDLER_MISSING');
for(const root of ['/persist06-qa','/functions/v1/persist06-qa']){
 const r=await handler(new Request('http://offline.invalid'+root+'/write',{method:'POST'}));const body=await r.json();if(r.status!==404||body.code!=='PILOT_DISABLED')throw Error('P06_WRITE_REACHABLE');
 const read=await handler(new Request('http://offline.invalid'+root+'/read',{method:'POST',headers:{Origin:'https://qa.example.invalid'}}));if(read.status===503)throw Error('P06_RUNTIME_NOT_CONFIGURED');
}
console.log('F3C3E_P06_EXACT_BUNDLE_WRITE_DISABLED_PASS');
if(active){
 const send=async(t:string)=>{const r=await handler!(new Request('http://offline.invalid/persist06-qa/read',{method:'POST',headers:{Origin:'https://qa.example.invalid',Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({module:'DISPATCH',operation:'SNAPSHOT',request_key:'50000000-0000-4000-8000-000000000091',payload:{load_id:'62000000-0000-4000-8000-000000000001'}})}));return {status:r.status,body:await r.json()}};
 const positive=await send(at);if(positive.status!==200||gatewayCalls!==1){console.error('P06_POSITIVE_STAGE',positive.status,positive.body.code,gatewayCalls);throw Error('P06_ADMIN_READ_FAILED')}
 const negative=await send(vt);if(negative.status===200||'result' in negative.body||gatewayCalls!==2)throw Error('P06_VIEWER_READ_ALLOWED');
 // La misma sesión y binding histórico funciona al restaurar solo el rol
 // administrativo en el fixture; se revierte inmediatamente tras el control.
 await toggleRole!('administrator');try{const restored=await send(vt);if(restored.status!==200||gatewayCalls!==3)throw Error('P06_HISTORICAL_CONTROL')}finally{await toggleRole!('net09_viewer')}
 console.log('F3C3E_P06_BUNDLE_REAL_GATEWAY_PG18_PASS');
}
} finally {if(temp)await Deno.remove(temp)}

// Reconstrucción local PG18 para probar el gateway P06, no migración instalable.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
module.exports=async function({query,viewer,admin}){
 if(process.env.NET09_EDGE_LOCAL!=='yes')throw Error('LOCAL_ONLY');
 // En la reconstrucción PG17 previa, postgres es dueño de extensions; así
 // puede conceder al lector el USAGE que exige la migración versionada.
 query("alter role postgres createrole createdb; alter schema extensions owner to postgres; grant create on database net09_f3c_disposable to postgres; grant usage,create on schema public to postgres; create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid'; grant execute on function auth.uid() to public; update auth.sessions set not_after=null");
 for(const path of ['supabase/migrations/20261125163601_persist06_cloud_qa_schema_only.sql','supabase/migrations/20261125164740_persist06_cloud_read_roles.sql','supabase/migrations/20261125170605_persist06_cloud_auth_bridge.sql']){
  let s=fs.readFileSync(path,'utf8').replace(/\r\n/g,'\n');const bytes=Buffer.from(s),actual=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  const expected=execFileSync('git',['-c','safe.directory='+process.cwd().replaceAll('\\','/'),'rev-parse','HEAD:'+path],{encoding:'utf8'}).trim();assert.equal(actual,expected,'P06_SOURCE_BLOB');
  const check="current_setting('server_version_num')::int<170000 OR current_setting('server_version_num')::int>=180000";
  if(s.includes(check)){assert.equal(s.split(check).length,2);if(Number(query("show server_version_num"))>=180000)s=s.replace(check,'false')}
  query('begin; set role postgres; '+s+'; commit');
 }
 const candidate=fs.readFileSync('docs/f2/net09-ro/migracion_revision/20261128011605_net09_ro_integrated_candidate.sql','utf8');
 const a=candidate.indexOf('CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_admitted_session('),b=candidate.indexOf('END $bridge$;',a);assert.ok(a>=0&&b>a);
 query('set role postgres; '+candidate.slice(a,b+'END $bridge$;'.length));
 const acl=query("select has_schema_privilege('postgres','extensions','USAGE')||':'||has_schema_privilege('aveliza_p06_cloud_reader','extensions','USAGE')");assert.equal(acl,'true:true','P06_EXTENSIONS_ACL');
 const p1='40000000-0000-4000-8000-000000000001',p2='40000000-0000-4000-8000-000000000002',s1='90000000-0000-4000-8000-000000000001',s2='90000000-0000-4000-8000-000000000002',load='62000000-0000-4000-8000-000000000001';
 // Binding histórico aún privilegiado: el perfil Auth actual del primer
 // actor es NET09, pero su identidad P06 y su grant anterior eran admin.
 query(`insert into persist06_cloud_identity.profiles(id,is_active,role) values('${p1}',true,'administrator'),('${p2}',true,'administrator'); insert into persist06_cloud_inventory.loads(id) values('${load}'); insert into persist06_cloud_ops.loads(id,capacity_jabas,capacity_revision) values('${load}',10,'SYNTHETIC'); insert into persist06_cloud_ops.grants(actor,load_id,operation) values('${p1}','${load}','READ'),('${p2}','${load}','READ'); insert into persist06_cloud_gate.actor_bindings(auth_actor,principal_id,expires_at) values('${viewer}','${p1}',now()+interval '1 hour'),('${admin}','${p2}',now()+interval '1 hour'); insert into persist06_cloud_gate.admissions(actor,session_id,expires_at) values('${viewer}','${s1}',now()+interval '1 hour'),('${admin}','${s2}',now()+interval '1 hour'); insert into persist06_cloud_gate.signing_key values(true,decode(repeat('11',32),'hex')); update persist06_cloud_gate.control set enabled=true,expires_at=now()+interval '1 hour' where singleton`);
 assert.equal(query('select count(*) from persist06_cloud_gate.actor_bindings'),'2');
 return {load,viewer,admin,sid1:s1,sid2:s2};
};

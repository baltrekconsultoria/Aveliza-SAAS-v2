// Solo stack local desechable: verifica resultados y ausencia de efectos de inventarios.
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
const db=new URL(process.env.DB_URL??'');
if(db.hostname!=='127.0.0.1'||db.pathname!=='/postgres'||process.env.NET09_LOCAL_STACK!=='yes')throw Error('LOCAL_ONLY');
const args=['-X','-v','ON_ERROR_STOP=1','-Atq','-F','|'];
const exec=(params,input,url=db.toString())=>execFileSync('psql',[url,...args,...params],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const sql=s=>exec(['-c',s]);const script=f=>exec(['-f',f]);
const must=(v,s)=>{if(!v)throw Error(s)};
const fingerprint=()=>sql(`select md5((select coalesce(string_agg(n.nspname||'.'||c.relname||':'||c.relkind::text||':'||c.relrowsecurity||':'||c.relforcerowsecurity||':'||coalesce(c.relacl::text,''),',' order by n.nspname,c.relname),'') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','storage','net09_t1_private','supabase_migrations'))|| (select coalesce(string_agg(n.nspname||'.'||p.oid::regprocedure::text||':'||md5(pg_get_functiondef(p.oid))||':'||coalesce(p.proacl::text,''),',' order by p.oid::regprocedure::text),'') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','t2','persist06_cloud_gate','net09_t1_private') and p.prokind='f')|| (select coalesce(string_agg(policyname||':'||coalesce(qual,'')||':'||coalesce(with_check,''),',' order by schemaname,tablename,policyname),'') from pg_policies where schemaname in ('public','storage','net09_t1_private'))|| (select coalesce(string_agg(version,',' order by version),'') from supabase_migrations.schema_migrations)|| (select count(*)::text from public.profiles))`);
let restore=null,stage='BOOTSTRAP';
try{
 if(sql("select rolsuper from pg_roles where rolname='postgres'")==='t'){
  const pass=randomBytes(24).toString('hex');sql(`create role net09_inventory_bootstrap login superuser password '${pass}'; alter role postgres nosuperuser createrole createdb replication bypassrls;`);const u=new URL(db);u.username='net09_inventory_bootstrap';u.password=pass;restore=u.toString();
 }
 must(sql("select current_setting('server_version_num')::int between 170000 and 179999")==='t','PG17_REQUIRED');
 must(sql('select count(*) from supabase_migrations.schema_migrations')==='87','HISTORY_PRE');
 stage='PRE_FINGERPRINT';const base='docs/f2/net09-ro/',before=fingerprint();
 stage='PRE_INVENTORY';
 const inventory=script(base+'inventario_solo_lectura.sql');must(inventory.includes('authenticated')&&inventory.includes('postgres')&&inventory.includes('profiles'),'PRE_INVENTORY');
 stage='PRE_HASHES';const pre=script(base+'preflight_hashes_solo_lectura.sql').split('\n');
 must(pre.length===13&&pre.slice(0,12).every(x=>x.endsWith('|t'))&&pre[12]==='t|t|t|t|t','PRE_EXPECTATIONS');
 stage='DRIFT';const text=readFileSync(base+'preflight_hashes_solo_lectura.sql','utf8').replace('d806d459b187bafd1a9caf68d00aecac','00000000000000000000000000000000');
 const drift=exec([],text).split('\n');must(drift.some(x=>x.includes('public.is_active_user()')&&x.endsWith('|f')),'DRIFT_NOT_DETECTED');
 must(fingerprint()===before,'PRE_MODIFIED');
 stage='INSTALL';sql(readFileSync(base+'migracion_revision/20261128011605_net09_ro_integrated_candidate.sql','utf8'));
 const installed=fingerprint();
 stage='POST_INVENTORY';const postInventory=script(base+'inventario_solo_lectura.sql');must(postInventory.includes('net09_t1_private')&&postInventory.includes('t1_ro_routes_by_date_v1'),'POST_INVENTORY');
 const post=script(base+'postflight_solo_lectura.sql');must(post.split('\n')[0]==='0'&&post.split('\n')[1]==='0','POST_ASSIGNMENTS');
 must(sql("select (select count(*)=0 from public.profiles where role::text='net09_viewer') and (select count(*)=0 from net09_t1_private.route_grants) and not has_table_privilege('authenticated','net09_t1_private.route_grants','SELECT') and not has_function_privilege('anon','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE') and has_function_privilege('authenticated','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE') and not pg_has_role('authenticated','aveliza_net09_reader','MEMBER') and (select relrowsecurity and relforcerowsecurity from pg_class where oid='net09_t1_private.route_grants'::regclass)")==='t','POST_ACL_RLS');
 must(sql("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='net09_t1_private' or n.nspname='public' and p.proname in ('is_active_user','t1_ro_routes_by_date_v1','t1_ro_route_detail_v1')) and p.prokind='f' and md5(pg_get_functiondef(p.oid)) is not null")>='6','POST_HASHES');
 must(sql('select count(*) from supabase_migrations.schema_migrations')==='87','HISTORY_CHANGED');
 must(fingerprint()===installed,'POST_MODIFIED');
 console.log('F3C3E_PG17_INVENTORY_READ_ONLY_PASS');
}catch(e){const err=String(e?.stderr??'').match(/ERROR:\s*([^\r\n]+)/)?.[1]??'';console.error('F3C3E inventory failed:',stage,/^[A-Z0-9_]+$/.test(e?.message??'')?e.message:'SQL_OR_CLI_ERROR',err);process.exitCode=1}
finally{if(restore)exec(['-c','alter role postgres superuser;'],undefined,restore)}

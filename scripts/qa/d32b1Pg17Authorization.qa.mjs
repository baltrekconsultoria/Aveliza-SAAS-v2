// The caller must also verify Docker container identity and forwarded loopback ports.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
const db=new URL(process.env.DB_URL??'');const api=new URL(process.env.API_URL??'');
if(db.protocol!=='postgresql:'||db.hostname!=='127.0.0.1'||db.port!=='58422'||db.pathname!=='/postgres'||api.protocol!=='http:'||api.hostname!=='127.0.0.1'||api.port!=='58421'||process.env.NET09_LOCAL_STACK!=='yes'||!process.env.ANON_KEY||!process.env.SERVICE_ROLE_KEY)throw Error('LOCAL_STACK_REQUIRED');
const sql=q=>execFileSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
const req=async(path,method,body,key=anon,token=key)=>{const r=await fetch(new URL(path,api),{method,headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});let data=null;try{data=await r.json()}catch{}return {status:r.status,data}};
try {
  assert.equal(sql(`select current_setting('server_version_num')::int between 170000 and 179999 and (select count(*) from supabase_migrations.schema_migrations)=90`),'t');
  const catalog=sql(`select
    (select not rolcanlogin and not rolsuper and not rolbypassrls from pg_roles where rolname='aveliza_net09_reader')
    and not pg_has_role('authenticated','aveliza_net09_reader','MEMBER')
    and not has_schema_privilege('aveliza_net09_reader','net09_t1_private','CREATE')
    and (select relrowsecurity and relforcerowsecurity from pg_class where oid='net09_t1_private.route_grants'::regclass)
    and not has_any_column_privilege('anon','net09_t1_private.route_grants','SELECT')
    and not has_any_column_privilege('authenticated','net09_t1_private.route_grants','SELECT')
    and not has_any_column_privilege('service_role','net09_t1_private.route_grants','SELECT')
    and not has_column_privilege('aveliza_net09_reader','public.route_lines','price_per_kg_snapshot','SELECT')
    and has_column_privilege('aveliza_net09_reader','public.route_lines','assigned_crates','SELECT')
    and not has_table_privilege('aveliza_net09_reader','public.routes','UPDATE')
    and not has_function_privilege('anon','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE')
    and not has_function_privilege('service_role','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE')
    and has_function_privilege('authenticated','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE')
    and not has_function_privilege('anon','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE')
    and not has_function_privilege('service_role','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE')
    and has_function_privilege('authenticated','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE')
    and not has_function_privilege('authenticated','net09_t1_private.verified_actor()','EXECUTE')
    and (select pg_get_userbyid(proowner)='aveliza_net09_reader' from pg_proc where oid='net09_t1_private.list_routes(date,integer,integer)'::regprocedure)
    and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='persist07_sales' and c.relkind='r' and not (c.relrowsecurity and c.relforcerowsecurity))
    and (select count(*)=13 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='persist07_sales' and c.relkind='r')
    and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='persist07_sales' and c.relkind='r' and (has_any_column_privilege('anon',c.oid,'SELECT') or has_any_column_privilege('authenticated',c.oid,'SELECT') or has_any_column_privilege('service_role',c.oid,'SELECT')))
    and not has_table_privilege('authenticated','persist07_sales.sales_order_headers','SELECT')
    and not has_table_privilege('anon','persist07_sales.sales_order_headers','SELECT')
    and not has_function_privilege('service_role','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','EXECUTE')
    and not has_function_privilege('service_role','persist07_sales_api.worker_step(text,text,uuid,text,jsonb)','EXECUTE')
    and (select not enabled from persist07_sales.worker_control where singleton)
    and (select count(*)=0 from persist07_sales.sales_order_headers)
    and (select count(*)=0 from persist07_sales.sync_page_receipts)
    and (select not enabled from persist06_cloud_gate.control where singleton)
    and (select not enabled from persist06_cloud_gate.write_control where singleton)
    and (select not enabled from persist06_cloud_gate.evidence_control where singleton)`);
  assert.equal(catalog,'t','CATALOG_ACL_RLS_P06_P07');
  const pwd='synthetic-'+randomBytes(12).toString('hex'),email='qa-'+randomBytes(6).toString('hex')+'@example.invalid';
  const created=await req('/auth/v1/admin/users','POST',{email,password:pwd,email_confirm:true},service,service);
  assert.ok([200,201].includes(created.status),'SYNTHETIC_USER_CREATE');const id=created.data?.id;assert.match(id,/^[0-9a-f-]{36}$/i);
  sql(`update public.profiles set role='net09_viewer',is_active=true where id='${id}'::uuid;
    insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,expires_at)
    select '${id}'::uuid,r.id,r.purchase_order_id,case when r.departure_order=1 then now()+interval '1 hour' else now()-interval '1 second' end
    from public.routes r where r.route_date='2031-02-03' and r.departure_order in (1,2);`);
  const login=await req('/auth/v1/token?grant_type=password','POST',{email,password:pwd});assert.equal(login.status,200,'LOGIN');const token=login.data?.access_token;assert.ok(token,'TOKEN');
  const list=(limit,offset)=>req('/rest/v1/rpc/t1_ro_routes_by_date_v1','POST',{p_route_date:'2031-02-03',p_limit:limit,p_offset:offset},anon,token);
  const detail=(n,limit=50)=>req('/rest/v1/rpc/t1_ro_route_detail_v1','POST',{p_route_id:`15000000-0000-4000-8000-${String(n).padStart(12,'0')}`,p_line_limit:limit},anon,token);
  const before=sql(`select md5((select jsonb_agg(to_jsonb(r) order by r.id)::text from public.routes r where r.route_date='2031-02-03')||(select jsonb_agg(to_jsonb(o) order by o.id)::text from public.purchase_orders o where o.dispatch_date='2031-02-03'))`);
  let r=await list(20,0);assert.equal(r.status,200);assert.equal(r.data.items.length,1,'EXPIRED_LIST');
  r=await detail(1);assert.equal(r.status,200);assert.equal(r.data.lines[0].actual,0);assert.equal(r.data.trailer,null);assert.ok(!('price' in r.data),'PRICE_EXPOSED');
  assert.ok((await detail(2)).status>=400,'EXPIRED_DETAIL');assert.ok((await detail(22)).status>=400,'CROSS_ROUTE');
  for(const [limit,offset] of [[19,0],[20,1],[20,200],[20,-20]])assert.ok((await list(limit,offset)).status>=400,'INVALID_LIMIT_OFFSET');
  assert.ok((await detail(1,51)).status>=400,'INVALID_DETAIL_LIMIT');
  const route='15000000-0000-4000-8000-000000000001';
  const unauthorized=await req('/rest/v1/routes?id=eq.'+route,'PATCH',{origin:'SYNTHETIC_DENIED'},anon,token);
  assert.ok(unauthorized.status>=400||unauthorized.status===204,'UNEXPECTED_WRITE_RESULT');
  const after=sql(`select md5((select jsonb_agg(to_jsonb(r) order by r.id)::text from public.routes r where r.route_date='2031-02-03')||(select jsonb_agg(to_jsonb(o) order by o.id)::text from public.purchase_orders o where o.dispatch_date='2031-02-03'))`);assert.equal(after,before,'COMMERCIAL_MUTATION');
  sql(`update net09_t1_private.route_grants set revoked_at=now() where profile_id='${id}'::uuid and expires_at>now()`);
  assert.ok((await detail(1)).status>=400,'REVOCATION');
  assert.ok((await req('/auth/v1/logout','POST',undefined,anon,token)).status<300,'LOGOUT');
  const rpc='/rest/v1/rpc/t1_ro_routes_by_date_v1';const body={p_route_date:'2031-02-03',p_limit:20,p_offset:0};
  assert.ok((await req(rpc,'POST',body)).status>=400,'ANON_DENIAL');
  assert.ok((await req(rpc,'POST',body,service,service)).status>=400,'SERVICE_ROLE_DENIAL');
  for(const role of ['administrator','buyer','t1_programmer','driver']) {
    const otherEmail='qa-'+randomBytes(6).toString('hex')+'@example.invalid';
    const other=await req('/auth/v1/admin/users','POST',{email:otherEmail,password:pwd,email_confirm:true},service,service);
    assert.ok([200,201].includes(other.status),'SYNTHETIC_ROLE_USER');const otherId=other.data?.id;assert.match(otherId,/^[0-9a-f-]{36}$/i);
    sql(`update public.profiles set role='${role}',is_active=true where id='${otherId}'::uuid`);
    const otherLogin=await req('/auth/v1/token?grant_type=password','POST',{email:otherEmail,password:pwd});assert.equal(otherLogin.status,200,'ROLE_LOGIN');
    assert.ok((await req(rpc,'POST',body,anon,otherLogin.data.access_token)).status>=400,'NON_VIEWER_DENIAL');
  }
  console.log('D32B1_LOCAL_PG17_ACL_RLS_P06_P07_PASS');
  console.log('D32B1_LOCAL_AUTH_EXPIRY_LIMIT_ZERO_NULL_NO_MUTATION_PASS');
} catch(error) { console.error('D32B1_LOCAL_AUTHORIZATION_FAIL',error.code==='ERR_ASSERTION'?(error.message.split('\n')[0]):'LOCAL_OPERATION_ERROR');process.exitCode=1; }

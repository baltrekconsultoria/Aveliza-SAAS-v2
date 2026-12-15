\set ON_ERROR_STOP on
begin;
create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2='o' and coalesce(current_setting('test.revoked',true),'')<>'true'$$;
create schema p07_verified_scope;
create table p07_verified_scope.order_grants(profile_id uuid,delivery_date date,header_id text,expires_at timestamptz,revoked_at timestamptz,primary key(profile_id,delivery_date,header_id));
create schema persist07_sales_api;
create table persist07_sales_api.individual_read_grants(profile_id uuid primary key,revoked_at timestamptz);
alter table public.profiles add column role text not null default 'net09_viewer';
create function persist07_sales_api.can_read_orders() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s join public.profiles p on p.id=s.user_id join persist07_sales_api.individual_read_grants g on g.profile_id=p.id
 where s.id=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid and s.user_id=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid and (s.not_after is null or s.not_after>clock_timestamp()) and p.is_active and g.revoked_at is null)
$$;
\ir ../../supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql
insert into auth.users(id) values ('70000000-0000-4000-8000-000000000001'),('70000000-0000-4000-8000-000000000002');
insert into auth.sessions(id,user_id,not_after) values ('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',now()+interval '1 hour');
insert into public.profiles(id,is_active) values ('70000000-0000-4000-8000-000000000001',true),('70000000-0000-4000-8000-000000000002',true);
insert into persist07_sales_api.individual_read_grants(profile_id) values ('70000000-0000-4000-8000-000000000001');
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-01',now()+interval '1 hour');
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-02',now()+interval '1 hour');
insert into p07_verified_scope.order_grants(profile_id,delivery_date,header_id,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-01','o',now()+interval '1 hour'),('70000000-0000-4000-8000-000000000001','2026-12-02','o',now()+interval '1 hour');
do $$begin if has_schema_privilege('authenticated','f2_eval_private','USAGE') or has_table_privilege('authenticated','f2_eval_private.session_current','SELECT') then raise exception 'direct access granted';end if;end$$;
do $$begin if (select rolcanlogin or rolbypassrls from pg_roles where rolname='f2_eval_executor') or pg_has_role('authenticated','f2_eval_executor','member') or has_table_privilege('f2_eval_executor','auth.sessions','SELECT') or has_table_privilege('f2_eval_executor','p07_verified_scope.order_grants','SELECT') then raise exception 'executor privileges excessive';end if;end$$;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
set session authorization authenticator;
set local role authenticated;
do $$ declare p jsonb:='{"plans":[{"id":"a","orderId":"o","lineId":"l","crates":5}],"captures":[],"history":[],"trailers":[]}'::jsonb; r jsonb;
begin
 r:=public.f2_eval_session_save('2026-12-01',0,'72000000-0000-4000-8000-000000000001',p);if (r->>'revision')::int<>1 then raise exception 'save';end if;
 r:=public.f2_eval_session_save('2026-12-01',0,'72000000-0000-4000-8000-000000000001',p);if r->>'replayed'<>'true' then raise exception 'replay';end if;
 begin perform public.f2_eval_session_save('2026-12-02',0,'72000000-0000-4000-8000-000000000001',p);raise exception 'cross-day request reused';exception when unique_violation then null;end;
 r:=public.f2_eval_session_receipt('2026-12-01','72000000-0000-4000-8000-000000000001');if r->>'found'<>'true' or (r->>'revision')::int<>1 then raise exception 'receipt';end if;
 if (public.f2_eval_session_load('2026-12-01')->>'revision')::int<>1 then raise exception 'load';end if;
 begin perform public.f2_eval_session_save('2026-12-01',0,'72000000-0000-4000-8000-000000000002',p);raise exception 'stale accepted';exception when serialization_failure then null;end;
 p:=jsonb_set(p,'{captures}','[{"id":"capture-a","assignmentId":"a","orderId":"o","lineId":"l","source":"simulator","crates":2}]');
 r:=public.f2_eval_session_save('2026-12-01',1,'72000000-0000-4000-8000-000000000003',p);if (r->>'revision')::int<>2 then raise exception 'capture';end if;
 begin perform public.f2_eval_session_save('2026-12-01',2,'72000000-0000-4000-8000-000000000004',jsonb_set(p,'{plans,0,crates}','3'));raise exception 'captured plan modified';exception when check_violation then null;end;
 begin perform public.f2_eval_session_save('2026-12-01',2,'72000000-0000-4000-8000-000000000005',jsonb_set(p,'{captures}','[]'));raise exception 'capture erased';exception when check_violation then null;end;
 begin perform public.f2_eval_session_save('2026-12-01',2,'72000000-0000-4000-8000-000000000006',jsonb_set(p,'{captures,0,source}','"physical"'));raise exception 'physical accepted';exception when invalid_parameter_value then null;end;
end $$;
select public.f2_eval_session_save('2026-12-02',0,'72000000-0000-4000-8000-000000000007','{"plans":[],"captures":[],"history":[{"after":{"orderId":"o"}}],"trailers":[]}'::jsonb);
select set_config('test.revoked','true',true);
do $$ begin begin perform public.f2_eval_session_load('2026-12-01');raise exception 'P07 revocation ignored';exception when insufficient_privilege then null;end;end $$;
do $$ begin begin perform public.f2_eval_session_load('2026-12-02');raise exception 'historical P07 revocation ignored';exception when insufficient_privilege then null;end;end $$;
select set_config('test.revoked','false',true);
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
do $$ begin begin perform public.f2_eval_session_load('2026-12-01');raise exception 'foreign session accepted';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":1,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
do $$ begin begin perform public.f2_eval_session_load('2026-12-01');raise exception 'expired token accepted';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":true}',true);
do $$ begin begin perform public.f2_eval_session_load('2026-12-01');raise exception 'anonymous accepted';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
reset role;
reset session authorization;
update persist07_sales_api.individual_read_grants set revoked_at=now() where profile_id='70000000-0000-4000-8000-000000000001';
set session authorization authenticator;
set local role authenticated;
do $$ begin begin perform public.f2_eval_session_load('2026-12-01');raise exception 'base grant revocation ignored';exception when insufficient_privilege then null;end;end $$;
reset role;
reset session authorization;
update persist07_sales_api.individual_read_grants set revoked_at=null where profile_id='70000000-0000-4000-8000-000000000001';
update f2_eval_private.actor_scope set revoked_at=now() where actor='70000000-0000-4000-8000-000000000001';
set session authorization authenticator;
set local role authenticated;
do $$ begin begin perform public.f2_eval_session_load('2026-12-01');raise exception 'revocation ignored';exception when insufficient_privilege then null;end;end $$;
rollback;
\echo F2_EVALUATION_PERSISTENCE_LOCAL_PASS

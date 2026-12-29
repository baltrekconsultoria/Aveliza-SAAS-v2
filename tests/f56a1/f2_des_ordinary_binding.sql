-- Run on the existing synthetic fixture after f2_des_synthetic_availability.sql.
\set ON_ERROR_STOP on
insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true),('5a000000-0000-4000-8000-000000000001','A','M2',false),('5a000000-0000-4000-8000-000000000002','B','M1',true) on conflict(site_id,module_code) do update set active=excluded.active,site_code=excluded.site_code;
create or replace function public.des_test_bind(who int,c text,s uuid) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_bind_synthetic_source('2026-12-01',c,s)::text;exception when others then return sqlerrm;end$$;
create or replace function public.des_test_module(who int) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_ticket_modules('2026-12-01')::text;exception when others then return sqlerrm;end$$;
create or replace function public.des_test_annul(who int,c text) returns text language plpgsql as $$declare p jsonb;begin perform public.t_claims(who);p:=public.f2_eval_session_load('2026-12-01')->'payload';p:=jsonb_set(p,'{annulments}',coalesce(p->'annulments','[]'::jsonb)||jsonb_build_array(jsonb_build_object('captureId',c,'reason','QA','at','2026-12-01T12:00:00Z')));return public.t_save(who,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_bind(int,text,uuid),public.des_test_module(int),public.des_test_annul(int,text) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_modules',public.des_test_module(2);
insert into public.results select '11_other_site',public.des_test_module(5);
insert into public.results select '12_insufficient',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000002');
insert into public.results select '13_real_blocked',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000003');
insert into public.results select '14_annulled',public.des_test_bind(2,'c2','e1000000-0000-4000-8000-000000000001');
insert into public.results select '15_bind',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
insert into public.results select '16_replay',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
insert into public.results select '17_conflict',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000002');
reset role;reset session authorization;
do $$declare m jsonb;begin
 m:=(select v::jsonb from public.results where k='10_modules');if jsonb_array_length(m)<>1 or m->0->>'moduleCode'<>'M1' or m->0->>'siteCode'<>'A' then raise exception 'DES_TEST_MODULES %',m;end if;
 if (select v from public.results where k='11_other_site') not in ('DES_MODULE_DENIED','EVAL_DENIED') then raise exception 'DES_TEST_MODULE_SCOPE %',(select v from public.results where k='11_other_site');end if;
 if (select v from public.results where k='12_insufficient')<>'DES_ORDINARY_UNAVAILABLE' or (select v from public.results where k='13_real_blocked')<>'DES_ORDINARY_SOURCE_INVALID' or (select v from public.results where k='14_annulled')<>'DES_ORDINARY_CAPTURE_INVALID' then raise exception 'DES_TEST_BIND_REJECTIONS %',(select string_agg(k||'='||v,' ') from public.results where k between '12_insufficient' and '14_annulled');end if;
 if (select v::jsonb->>'quantity' from public.results where k='15_bind')<>'3' or (select v::jsonb->>'replayed' from public.results where k='16_replay')<>'true' or (select v from public.results where k='17_conflict')<>'DES_ORDINARY_BINDING_CONFLICT' then raise exception 'DES_TEST_BIND_RESULT';end if;
 if (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>7 then raise exception 'DES_TEST_BIND_RESERVATION';end if;
 raise notice 'DES_ORDINARY_BIND_MODULE_PASS';end$$;
set session authorization authenticator;set role authenticated;
insert into public.results select '18_annul',public.des_test_annul(2,'c1');
reset role;reset session authorization;
do $$begin if (select v from public.results where k='18_annul')<>'OK' or (select status from f2_eval_private.des_synthetic_ordinary_sources where capture_id='c1')<>'released' or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>4 then raise exception 'DES_TEST_ORDINARY_RELEASE %',(select v from public.results where k='18_annul');end if;raise notice 'DES_ORDINARY_RELEASE_PASS';end$$;
update f2_eval_private.actor_scope set revoked_at=now() where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01';
set session authorization authenticator;set role authenticated;
insert into public.results select '19_revoked',public.des_test_module(2);
reset role;reset session authorization;
update f2_eval_private.actor_scope set revoked_at=null where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01';
do $$begin if (select v from public.results where k='19_revoked') not in ('EVAL_DENIED','DES_MODULE_DENIED') then raise exception 'DES_TEST_MODULE_REVOKED %',(select v from public.results where k='19_revoked');end if;raise notice 'DES_MODULE_REVOCATION_PASS';end$$;

-- AVZ-INT-04: effective roles after 20261222240000 on a managed (non-superuser postgres) topology. Synthetic only.
-- Needs the full candidate chain, the availability fixture and T2 masters; leaves no rows behind.
\set ON_ERROR_STOP on
begin;
create temp table denied(k text primary key,v text) on commit drop;
grant all on denied to authenticated,anon,f2_eval_executor,postgres;
create function pg_temp.try(q text) returns text language plpgsql as $$declare n bigint;begin execute q;get diagnostics n=row_count;return 'ROWS '||n;exception when others then return sqlstate;end$$;
do $$begin
 if exists(select 1 from pg_roles where rolname='f2_des_install_window') then raise exception 'DES_WINDOW_STILL_OPEN';end if;
 if exists(select 1 from pg_roles where rolname='postgres' and rolsuper) then raise exception 'DES_TOPOLOGY_SUPERUSER';end if;
 if exists(select 1 from pg_roles where rolname='f2_eval_executor' and (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb)) then raise exception 'DES_EXECUTOR_ATTRIBUTES';end if;
 if exists(select 1 from pg_auth_members where member='f2_eval_executor'::regrole) then raise exception 'DES_EXECUTOR_MEMBER_OF';end if;
 if exists(select 1 from pg_auth_members where roleid='f2_eval_executor'::regrole and (inherit_option or set_option)) then raise exception 'DES_EXECUTOR_ASSUMABLE';end if;
 if pg_has_role('postgres','f2_eval_executor','SET') or pg_has_role('postgres','f2_eval_executor','USAGE') then raise exception 'DES_HOST_CAN_ASSUME';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','f2_eval_private') and p.prosecdef and p.proowner='postgres'::regrole and p.prosrc like '%f2_eval_private.%') then raise exception 'DES_DEFINER_OWNED_BY_POSTGRES';end if;
end$$;
insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty) values
 ('b9000000-0000-4000-8000-000000000001','SYNTHETIC_QA','QA','STOCK','access-qa','PRODUCT-QA','JABAS',5,0),
 ('b9000000-0000-4000-8000-000000000002','f2','QA','STOCK','access-productive','PRODUCT-QA','JABAS',9,0);

set local role f2_eval_executor;
do $$begin
 if exists(select 1 from t2.inventory_buckets where scope_id<>'SYNTHETIC_QA') then raise exception 'DES_PRODUCTIVE_VISIBLE';end if;
 if not exists(select 1 from t2.inventory_buckets where id='b9000000-0000-4000-8000-000000000001') then raise exception 'DES_SYNTHETIC_HIDDEN';end if;
end$$;
insert into denied values
 ('synthetic_reserve',pg_temp.try($q$update t2.inventory_buckets set reserved_qty=1,version=version+1 where id='b9000000-0000-4000-8000-000000000001'$q$)),
 ('productive_reserve',pg_temp.try($q$update t2.inventory_buckets set reserved_qty=1 where id='b9000000-0000-4000-8000-000000000002'$q$)),
 ('rescope',pg_temp.try($q$update t2.inventory_buckets set scope_id='f2' where id='b9000000-0000-4000-8000-000000000001'$q$)),
 ('bucket_insert',pg_temp.try($q$insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty) values(gen_random_uuid(),'SYNTHETIC_QA','QA','STOCK','x','P','JABAS',1,0)$q$)),
 ('bucket_delete',pg_temp.try($q$delete from t2.inventory_buckets$q$)),
 ('receipt_write',pg_temp.try($q$update t2.inventory_receipts set quantity=quantity$q$)),
 ('site_lock',pg_temp.try($q$select 1 from public.sites for share$q$)),
 ('vehicle_lock',pg_temp.try($q$select 1 from public.f2_vehicles for share$q$)),
 ('vehicle_write',pg_temp.try($q$update public.f2_vehicles set id=id$q$)),
 ('availability_write',pg_temp.try($q$update public.f2_vehicle_sites set available=false$q$)),
 ('driver_insert',pg_temp.try($q$insert into public.f2_drivers(full_name) values('x')$q$)),
 ('site_name_write',pg_temp.try($q$update public.sites set name=name$q$)),
 ('site_id_write',pg_temp.try($q$update public.sites set id=id$q$)),
 ('site_created_write',pg_temp.try($q$update public.sites set created_at=created_at$q$));
reset role;

set local role authenticated;
insert into denied values
 ('api_bucket',pg_temp.try($q$select 1 from t2.inventory_buckets$q$)),
 ('api_private',pg_temp.try($q$select 1 from f2_eval_private.des_excess_sources$q$)),
 ('api_provision',pg_temp.try($q$select f2_eval_private.des_qa_provision_source(null,null,null,null,null,null,null,null,null,null)$q$));
reset role;
set local role anon;
insert into denied values('anon_bindings',pg_temp.try($q$select public.f2_eval_synthetic_bindings('2026-12-01')$q$));
reset role;
set local role postgres;
insert into denied values
 ('host_write',pg_temp.try($q$update f2_eval_private.des_excess_claims set status=status$q$)),
 ('host_execute',pg_temp.try($q$select f2_eval_private.require_scope('2026-12-01')$q$));
reset role;

do $$declare t text;c text;begin
 -- The lock privilege sits on one column: nothing over identifiers, codes, names or status.
 foreach t in array array['public.sites','public.f2_vehicles','public.f2_drivers'] loop
  for c in select attname from pg_attribute where attrelid=t::regclass and attnum>0 and not attisdropped and attname<>'created_at' loop
   if has_column_privilege('f2_eval_executor',t,c,'UPDATE') then raise exception 'DES_LOCK_PRIVILEGE_TOO_WIDE %.%',t,c;end if;
  end loop;
 end loop;end$$;
do $$declare got text;want text:='api_bucket=42501,api_private=42501,api_provision=42501,anon_bindings=42501,availability_write=42501,bucket_delete=42501,bucket_insert=42501,driver_insert=42501,host_execute=42501,host_write=42501,productive_reserve=ROWS 0,receipt_write=42501,rescope=42501,site_created_write=42501,site_id_write=42501,site_lock=ROWS 2,site_name_write=42501,synthetic_reserve=ROWS 1,vehicle_write=42501';
begin
 select string_agg(k||'='||v,',' order by k) into got from denied where k<>'vehicle_lock';
 if got<>(select string_agg(x,',' order by split_part(x,'=',1)) from unnest(string_to_array(want,',')) x) then raise exception 'DES_ACCESS_MATRIX %',got;end if;
 if (select v from denied where k='vehicle_lock') !~ '^ROWS [1-9]' then raise exception 'DES_MASTER_LOCK %',(select v from denied where k='vehicle_lock');end if;
 raise notice 'DES_HOSTED_ACCESS_PASS %',got;
end$$;
rollback;

-- Evaluacion PES-F2 bloque B (B5). CANDIDATO: no aplicado en remoto.
-- Maestro permanente de jabas sobre f2_eval_private.crate_tares (20261216240000): nombre, identificador, activo,
-- auditoria y altas/cambios solo por administrador (public.is_admin). Sin borrado: se desactiva.
-- JR y CI quedan pendientes, sin tara. Las pesadas ya guardadas conservan su tara. Ejecutar completo en una transaccion.
begin;
do $$begin
 if to_regclass('f2_eval_private.crate_tares') is null or to_regprocedure('public.is_admin()') is null then raise exception 'EVAL_PREREQUISITE'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant execute on function public.is_admin() to f2_eval_executor;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

alter table f2_eval_private.crate_tares
 add column id uuid not null default gen_random_uuid(),
 add column name text not null default '' check(length(name)<=80),
 add column active boolean not null default true,
 add column created_at timestamptz not null default now(),
 add column created_by uuid,
 add column updated_at timestamptz not null default now(),
 add column updated_by uuid,
 alter column tare_kg drop not null,
 add constraint crate_tares_id_key unique(id),
 add constraint crate_tares_pending check(not active or tare_kg is not null);
update f2_eval_private.crate_tares set name='Sin envase' where code='SE';
insert into f2_eval_private.crate_tares(code,tare_kg,name,active) values ('JR',null,'Pendiente de confirmar',false),('CI',null,'Pendiente de confirmar',false);

create table f2_eval_private.crate_tare_history(
 entry bigint generated always as identity primary key, crate_id uuid not null, code text not null, name text not null,
 tare_kg numeric(6,3), active boolean not null, changed_at timestamptz not null default now(), changed_by uuid
);
alter table f2_eval_private.crate_tare_history enable row level security;
revoke all on f2_eval_private.crate_tare_history from public,anon,authenticated;

create function f2_eval_private.crate_audit_trigger() returns trigger
language plpgsql set search_path='' as $$
begin
 insert into f2_eval_private.crate_tare_history(crate_id,code,name,tare_kg,active,changed_by) values(new.id,new.code,new.name,new.tare_kg,new.active,new.updated_by);
 return new;
end$$;
revoke all on function f2_eval_private.crate_audit_trigger() from public,anon,authenticated;
create trigger f2_eval_crate_audit after insert or update on f2_eval_private.crate_tares
 for each row execute function f2_eval_private.crate_audit_trigger();

-- Una pesada nueva solo admite jabas activas y con su tara vigente.
create or replace function f2_eval_private.crate_tares_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; c jsonb;
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 for c in
  select x from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) x
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'captures','[]'::jsonb)) prev where prev=x)
 loop
  if not exists(select 1 from f2_eval_private.crate_tares t where t.code=c->>'crate' and t.active and jsonb_typeof(c->'tarePerCrate')='number' and t.tare_kg=(c->>'tarePerCrate')::numeric) then
   raise exception 'EVAL_TARE' using errcode='23514'; end if;
 end loop;
 return new;
end$$;

-- Lectura: administrador o persona con una jornada de evaluacion vigente.
create function public.f2_eval_crate_types() returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; allowed boolean;
begin
 begin a:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid; exception when others then raise exception 'CRATE_DENIED' using errcode='42501'; end;
 if a is null then raise exception 'CRATE_DENIED' using errcode='42501'; end if;
 allowed:=public.is_admin() is true or exists(select 1 from f2_eval_private.actor_scope s where s.actor=a and s.revoked_at is null and s.expires_at>clock_timestamp());
 if not allowed and to_regclass('f2_eval_private.day_members') is not null then
  allowed:=exists(select 1 from f2_eval_private.day_members m where m.actor=a and m.revoked_at is null and m.expires_at>clock_timestamp());
 end if;
 if not allowed then raise exception 'CRATE_DENIED' using errcode='42501'; end if;
 return jsonb_build_object('canEdit',public.is_admin() is true,'types',coalesce((select jsonb_agg(jsonb_build_object(
   'id',t.id,'code',t.code,'name',t.name,'tareKg',t.tare_kg,'active',t.active,'updatedAt',t.updated_at) order by t.code) from f2_eval_private.crate_tares t),'[]'::jsonb));
end$$;

create function public.f2_eval_crate_type_save(p_id uuid,p_code text,p_name text,p_tare numeric,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 perform set_config('lock_timeout','3s',true);
 if public.is_admin() is not true then raise exception 'CRATE_DENIED' using errcode='42501'; end if;
 a:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 if p_code is null or p_code !~ '^[A-Z0-9]{1,6}$' then raise exception 'CRATE_CODE' using errcode='22023'; end if;
 if p_code='SE' then raise exception 'CRATE_FIXED' using errcode='22023'; end if;
 if p_name is null or length(p_name)>80 then raise exception 'CRATE_NAME' using errcode='22023'; end if;
 if p_tare is not null and (p_tare<0 or p_tare>50 or p_tare<>round(p_tare,3)) then raise exception 'CRATE_TARE' using errcode='22023'; end if;
 if p_active is null or (p_active and p_tare is null) then raise exception 'CRATE_PENDING' using errcode='22023'; end if;
 if p_id is null then
  begin
   insert into f2_eval_private.crate_tares(code,name,tare_kg,active,created_by,updated_by) values(p_code,p_name,p_tare,p_active,a,a);
  exception when unique_violation then raise exception 'CRATE_DUPLICATE' using errcode='23505';
  end;
 else
  -- El codigo no cambia despues del alta: las pesadas lo referencian.
  update f2_eval_private.crate_tares set name=p_name,tare_kg=p_tare,active=p_active,updated_at=clock_timestamp(),updated_by=a where id=p_id and code=p_code;
  if not found then raise exception 'CRATE_CODE' using errcode='22023'; end if;
 end if;
end$$;
revoke all on function public.f2_eval_crate_types(),public.f2_eval_crate_type_save(uuid,text,text,numeric,boolean) from public,anon,authenticated;
grant execute on function public.f2_eval_crate_types(),public.f2_eval_crate_type_save(uuid,text,text,numeric,boolean) to authenticated;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;

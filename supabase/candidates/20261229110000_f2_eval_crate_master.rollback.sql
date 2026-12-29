-- Reversa de 20261229110000. Se niega si el maestro ya tuvo altas o cambios, para no perderlos.
begin;
do $$begin
 if exists(select 1 from f2_eval_private.crate_tare_history where changed_by is not null) then raise exception 'CRATE_DATA_PRESENT'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

drop function public.f2_eval_crate_types();
drop function public.f2_eval_crate_type_save(uuid,text,text,numeric,boolean);
drop trigger f2_eval_crate_audit on f2_eval_private.crate_tares;
drop function f2_eval_private.crate_audit_trigger();
drop table f2_eval_private.crate_tare_history;
delete from f2_eval_private.crate_tares where code in ('JR','CI') and tare_kg is null;
alter table f2_eval_private.crate_tares
 drop constraint crate_tares_pending, drop constraint crate_tares_id_key,
 drop column id, drop column name, drop column active, drop column created_at, drop column created_by, drop column updated_at, drop column updated_by,
 alter column tare_kg set not null;

create or replace function f2_eval_private.crate_tares_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; c jsonb;
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 for c in
  select x from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) x
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'captures','[]'::jsonb)) prev where prev=x)
 loop
  if not exists(select 1 from f2_eval_private.crate_tares t where t.code=c->>'crate' and jsonb_typeof(c->'tarePerCrate')='number' and t.tare_kg=(c->>'tarePerCrate')::numeric) then
   raise exception 'EVAL_TARE' using errcode='23514'; end if;
 end loop;
 return new;
end$$;

reset role;
revoke execute on function public.is_admin() from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;

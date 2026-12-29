-- Evaluacion: el neto de cada pesada nueva se comprueba en el servidor: neto = bruto - jabas x tara.
-- La tara contra catalogo la valida 20261216240000. No escribe en T1.
-- Las pesadas ya guardadas se conservan como se registraron. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create function f2_eval_private.capture_net_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; c jsonb;
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 for c in
  select x from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) x
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'captures','[]'::jsonb)) prev where prev=x)
 loop
  if jsonb_typeof(c->'crates') is distinct from 'number' or jsonb_typeof(c->'tarePerCrate') is distinct from 'number'
     or jsonb_typeof(c->'gross') is distinct from 'number' or jsonb_typeof(c->'net') is distinct from 'number' then
   raise exception 'EVAL_NET' using errcode='23514'; end if;
  if (c->>'crates')::numeric<1 or (c->>'crates')::numeric<>trunc((c->>'crates')::numeric) or (c->>'tarePerCrate')::numeric<0 or (c->>'net')::numeric<=0
     or abs((c->>'gross')::numeric-(c->>'crates')::numeric*(c->>'tarePerCrate')::numeric-(c->>'net')::numeric)>0.01 then
   raise exception 'EVAL_NET' using errcode='23514'; end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.capture_net_trigger() from public,anon,authenticated;
create trigger f2_eval_capture_net before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.capture_net_trigger();

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;

-- Evaluacion: la tara unitaria de cada pesada nueva se valida en el servidor contra el catalogo confirmado.
-- Espejo de src/features/warehouseT2/warehouseT2QaCrateTypes.ts (la prueba de CI compara ambos). No escribe en T1.
-- Las pesadas ya guardadas conservan la tara con la que se registraron. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create table f2_eval_private.crate_tares(code text primary key, tare_kg numeric(6,3) not null check(tare_kg>=0));
alter table f2_eval_private.crate_tares enable row level security;
revoke all on f2_eval_private.crate_tares from public,anon,authenticated;
insert into f2_eval_private.crate_tares(code,tare_kg) values
 ('C',7.05),('M',7.00),('CU',5.10),('BM',3.00),('BMA',2.20),('BA',3.00),('BT',2.50),('JS',6.80),('BJ',4.50),('BP',7.10),('JM',6.70),('JC',6.90),('JA',6.20),('SE',0);

create function f2_eval_private.crate_tares_trigger() returns trigger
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
revoke all on function f2_eval_private.crate_tares_trigger() from public,anon,authenticated;
create trigger f2_eval_crate_tares before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.crate_tares_trigger();

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;

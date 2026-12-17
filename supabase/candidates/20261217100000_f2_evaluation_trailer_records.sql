-- Evaluacion: los registros por trailer (recepcion, jabas, guia y cierre) solo se agregan, y un trailer cerrado
-- no admite registros nuevos. Misma regla que src/f2Live/trailerRecords.ts, aplicada en el servidor. No define
-- reapertura y no escribe en T1. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create function f2_eval_private.trailer_records_trigger() returns trigger
language plpgsql set search_path='' as $$
declare before jsonb:='[]'::jsonb; after jsonb:=coalesce(new.payload->'trailerEvents','[]'::jsonb); kept int; i int;
begin
 if tg_op='UPDATE' then before:=coalesce(old.payload->'trailerEvents','[]'::jsonb); end if;
 if jsonb_typeof(after)<>'array' then raise exception 'EVAL_TRAILER' using errcode='23514'; end if;
 kept:=jsonb_array_length(before);
 if jsonb_array_length(after)<kept then raise exception 'EVAL_TRAILER_HISTORY' using errcode='23514'; end if;
 for i in 0..kept-1 loop
  if after->i is distinct from before->i then raise exception 'EVAL_TRAILER_HISTORY' using errcode='23514'; end if;
 end loop;
 for i in kept..jsonb_array_length(after)-1 loop
  if coalesce(after->i->>'routeId','')='' or coalesce(after->i->>'type','') not in ('received','mix','guide','close') then
   raise exception 'EVAL_TRAILER' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(after) with ordinality e(x,n)
     where n<=i and x->>'type'='close' and x->>'routeId'=after->i->>'routeId') then
   raise exception 'EVAL_TRAILER_CLOSED' using errcode='23514'; end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.trailer_records_trigger() from public,anon,authenticated;
create trigger f2_eval_trailer_records before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.trailer_records_trigger();

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;

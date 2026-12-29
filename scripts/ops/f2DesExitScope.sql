-- Habilita a UNA cuenta para autorizar salidas de camión en UNA jornada de evaluación; vence al terminar ese día (Lima).
-- Simulación por defecto. Aplicar con  -v apply=true.
-- Uso: psql -v email=<cuenta> -v day=AAAA-MM-DD [-v apply=true] -f este_archivo
-- Si la sesión no puede escribir la tabla, asume f2_eval_executor solo dentro de esta transacción y lo devuelve antes de cerrarla.
\set ON_ERROR_STOP on
\if :{?apply}
\else
\set apply false
\endif
begin;set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('des.args',json_build_object('email',:'email','day',:'day')::text,true);
do $$
declare a json:=current_setting('des.args')::json;v_day date;v_actor uuid;n integer;transient boolean;prior record;before text;after text;
begin
 v_day:=(a->>'day')::date;
 if v_day<(clock_timestamp() at time zone 'America/Lima')::date then raise exception 'EXIT_SCOPE_DAY_PAST';end if;
 if v_day>(clock_timestamp() at time zone 'America/Lima')::date+7 then raise exception 'EXIT_SCOPE_DAY_TOO_FAR';end if;
 select count(*),min(u.id::text)::uuid into n,v_actor from auth.users u where lower(u.email)=lower(a->>'email');
 if n<>1 then raise exception 'EXIT_SCOPE_ACCOUNT_UNKNOWN';end if;
 select coalesce(string_agg(m::text,',' order by m.roleid,m.member,m.grantor),'') into before from pg_auth_members m;
 transient:=not (has_table_privilege(current_user,'f2_eval_private.des_exit_scope','insert') and has_table_privilege(current_user,'f2_eval_private.des_exit_scope','update'));
 if transient then
  select inherit_option,set_option into prior from pg_auth_members where roleid='f2_eval_executor'::regrole and member=current_user::regrole and grantor=current_user::regrole;
  execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);
 end if;
 insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values(v_actor,v_day,(v_day+1)::timestamp at time zone 'America/Lima')
  on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
 if transient then
  if prior is null then execute format('revoke f2_eval_executor from %I granted by %I',current_user,current_user);
  else execute format('grant f2_eval_executor to %I with inherit %s, set %s',current_user,case when prior.inherit_option then 'true' else 'false' end,case when prior.set_option then 'true' else 'false' end);end if;
 end if;
 select coalesce(string_agg(m::text,',' order by m.roleid,m.member,m.grantor),'') into after from pg_auth_members m;
 if after<>before then raise exception 'EXIT_SCOPE_MEMBERSHIP_NOT_RESTORED';end if;
 raise notice 'Habilitación de salida para % · elevación temporal: % · membresías iguales a las previas',v_day,case when transient then 'usada y devuelta' else 'no necesaria' end;
end$$;
\if :apply
commit;
\echo 'Habilitación registrada.'
\else
rollback;
\echo 'Simulación: no se guardó nada. Repita con -v apply=true.'
\endif

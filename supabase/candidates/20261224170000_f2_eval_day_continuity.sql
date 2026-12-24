-- AVZ-CIERRE-06. Continuidad: las funciones operativas no vencen y la autorización de cada jornada se renueva en el servidor
-- al consultarla, solo mientras sigan vigentes perfil, función, sede y la fila no esté revocada. No crea jornadas pasadas,
-- no sube niveles, no toca salida, QA ni credenciales. Añade la guarda de escritura: función vigente y jornadas pasadas en
-- solo consulta salvo autorización explícita. No modifica las guardas de cierre ni de salida. Reversión: .rollback.sql.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if coalesce((select prosrc from pg_proc where oid=to_regprocedure('public.f2_eval_ensure_day(date)')),'') not like '%Past and far days are only consulted%'
  then raise exception 'CIERRE06_PREREQUISITE';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create or replace function public.f2_eval_ensure_day(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 today date:=(statement_timestamp() at time zone 'America/Lima')::date;site uuid;duty text;until timestamptz;shared uuid;renewed timestamptz;
begin
 if me is null or p_day is null or persist07_sales_api.can_read_verified_orders() is distinct from true then raise exception 'FUN03_OPEN_DENIED' using errcode='42501';end if;
 select h.level into duty from public.f2_t2_duty_holders() h where h.actor=me;
 site:=f2_eval_private.capture_site_current(me);
 if duty is null or site is null then raise exception 'FUN03_OPEN_DENIED' using errcode='42501';end if;
 -- Past and far days are only consulted: nothing is opened or reopened for them.
 if p_day between today and today+7 then
  until:=((p_day+2)::timestamp at time zone 'America/Lima');
  perform pg_advisory_xact_lock(hashtext('f2_open_day'||p_day::text));
  insert into f2_eval_private.actor_scope(actor,day,expires_at) values(me,p_day,until) on conflict(actor,day) do nothing;
  -- Someone who already saved an individual session for that day keeps it.
  if not exists(select 1 from f2_eval_private.day_members m where m.day=p_day and m.actor=me)
     and not exists(select 1 from f2_eval_private.session_current s where s.actor=me and s.day=p_day) then
   select m.owner into shared from f2_eval_private.day_members m
    where m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp() and f2_eval_private.capture_site_current(m.actor)=site
    order by m.owner limit 1;
   insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values(p_day,me,coalesce(shared,me),duty,until) on conflict(day,actor) do nothing;
  end if;
 end if;
 -- Renewal: only what this person already has for the day and nobody revoked, while profile, duty and site still hold.
 -- Nothing is created for a past or far day, and an expiry is moved only when less than a day is left.
 renewed:=greatest((p_day+2)::timestamp at time zone 'America/Lima',statement_timestamp()+interval '2 days');
 if not exists(select 1 from f2_eval_private.day_members m where m.day=p_day and m.actor=me
     and (m.revoked_at is not null or f2_eval_private.capture_site_current(m.owner) is distinct from site)) then
  update f2_eval_private.actor_scope a set expires_at=renewed
   where a.actor=me and a.day=p_day and a.revoked_at is null and a.expires_at<statement_timestamp()+interval '1 day';
  if exists(select 1 from f2_eval_private.actor_scope a where a.actor=me and a.day=p_day and a.revoked_at is null) then
   update f2_eval_private.day_members m set expires_at=renewed
    where m.actor=me and m.day=p_day and m.expires_at<statement_timestamp()+interval '1 day';
  end if;
 end if;
 return jsonb_build_object('day',p_day,'open',exists(select 1 from f2_eval_private.actor_scope a where a.actor=me and a.day=p_day and a.revoked_at is null and a.expires_at>clock_timestamp()));
end$$;
-- One write guard for every operation: the caller still holds a duty, and a day older than yesterday is only consulted
-- unless it keeps an explicit authorization (synthetic evaluation of the day, or the caller's own exit authorization).
create function f2_eval_private.write_authority_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;duty text;
begin
 if me is null then return new;end if;
 select h.level into duty from public.f2_t2_duty_holders() h where h.actor=me;
 if duty is null then raise exception 'EVAL_DUTY_REVOKED' using errcode='42501';end if;
 if new.day<(statement_timestamp() at time zone 'America/Lima')::date-1
    and not exists(select 1 from f2_eval_private.des_qa_receipt_scopes q where q.day=new.day and q.expires_at>statement_timestamp())
    and not exists(select 1 from f2_eval_private.des_exit_scope x where x.actor=me and x.day=new.day and x.revoked_at is null and x.expires_at>statement_timestamp()) then
  raise exception 'EVAL_DAY_READ_ONLY' using errcode='23514';end if;
 update f2_eval_private.day_members m set level=duty where m.actor=me and m.day=new.day and m.revoked_at is null
  and array_position(array['operador','supervisor','superior'],duty)<array_position(array['operador','supervisor','superior'],m.level);
 return new;
end$$;
revoke all on function f2_eval_private.write_authority_guard() from public;
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.write_authority_guard();
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.des_action_requests for each row execute function f2_eval_private.write_authority_guard();
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.des_close_requests for each row execute function f2_eval_private.write_authority_guard();
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.des_operational_adjustments for each row execute function f2_eval_private.write_authority_guard();
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.des_excess_sources for each row execute function f2_eval_private.write_authority_guard();
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.des_synthetic_ordinary_sources for each row execute function f2_eval_private.write_authority_guard();
create trigger f2_eval_0_write_authority before insert or update on f2_eval_private.fun06_captures for each row execute function f2_eval_private.write_authority_guard();
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
do $$begin
 if has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN';end if;
end$$;
-- Funciones T2 ya aprobadas (vencían el 01/01/2027): permanentes hasta revocación. Exactamente las dos vigentes.
do $$declare n integer;begin
 update t2.operational_duties set valid_until=null
  where revoked_at is null and duty_code in ('T2_PESADOR','T2_SUPERVISOR') and valid_until=timestamptz '2027-01-01 00:00 America/Lima';
 get diagnostics n=row_count;
 if n<>2 then raise exception 'CIERRE06_DUTIES_UNEXPECTED %',n;end if;
end$$;
notify pgrst, 'reload schema';
commit;

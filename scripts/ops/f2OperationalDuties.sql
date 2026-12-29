-- FUN-03: registra, con vencimiento, la función de pesaje de UNA cuenta. Sin ella esa cuenta puede consultar
-- las jornadas de su sede, pero no abrirlas para planificar ni pesar.
-- Simulación por defecto: solo muestra lo que haría. Aplicar con  -v apply=true.
-- Uso: psql -v email=<cuenta> -v duty=T2_PESADOR|T2_SUPERVISOR|T2_SUPERIOR -v until=AAAA-MM-DD -v admin=<quien autoriza> [-v apply=true] -f este_archivo
-- Retiro: la función vence sola al terminar la fecha indicada.
\set ON_ERROR_STOP on
\if :{?apply}
\else
\set apply false
\endif
begin;set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('fun03.args',json_build_object('email',:'email','duty',:'duty','until',:'until','admin',:'admin')::text,true);
do $$
declare a json:=current_setting('fun03.args')::json;subject uuid;admin uuid;ends timestamptz;r record;
begin
 if coalesce(a->>'duty','') not in ('T2_PESADOR','T2_SUPERVISOR','T2_SUPERIOR') then raise exception 'FUN03_DUTY_INVALID';end if;
 ends:=(((a->>'until')::date+1)::timestamp at time zone 'America/Lima');
 if ends<=clock_timestamp() or ends>clock_timestamp()+interval '60 days' then raise exception 'FUN03_DUTY_DATE: use una fecha vigente de hasta 60 días';end if;
 select p.id into subject from auth.users u join public.profiles p on p.id=u.id where lower(u.email)=lower(a->>'email') and p.is_active;
 select p.id into admin from auth.users u join public.profiles p on p.id=u.id where lower(u.email)=lower(a->>'admin') and p.is_active;
 if subject is null or admin is null then raise exception 'FUN03_DUTY_ACCOUNT: cuenta inexistente o inactiva';end if;
 select d.id,d.valid_until into r from t2.operational_duties d where d.profile_id=subject and d.duty_code=a->>'duty' and d.revoked_at is null;
 if found then
  if r.valid_until is null or r.valid_until>clock_timestamp() then raise notice 'La cuenta ya tiene esa función vigente; no se cambia nada.';return;end if;
  update t2.operational_duties set revoked_at=clock_timestamp(),revoked_by=admin where id=r.id;
 end if;
 insert into t2.operational_duties(profile_id,duty_code,assigned_by,valid_until,reason) values(subject,a->>'duty',admin,ends,'AVZ-FUN-03: evaluación de jornadas automáticas');
 raise notice 'Función % hasta %',a->>'duty',a->>'until';
end$$;
\if :apply
commit;
\echo 'Función registrada.'
\else
rollback;
\echo 'Simulación: no se guardó nada. Repita con -v apply=true.'
\endif

-- Operacion (no es migracion): comparte la jornada de evaluacion 01/12/2026 entre las dos personas ya habilitadas.
-- Titular: quien tiene la sesion guardada. Miembro: la otra persona, nivel operador, hasta el vencimiento de su
-- habilitacion. Se detiene si la situacion no es exactamente esa. No concede pedidos ni rutas. Requiere autorizacion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
do $$
declare d date:=date '2026-12-01'; titular uuid; miembro uuid; hasta timestamptz; n int;
begin
 select count(*) into n from f2_eval_private.session_current where day=d;
 if n<>1 then raise exception 'SHARE_STOP sesiones=%',n; end if;
 select actor into titular from f2_eval_private.session_current where day=d;
 select count(*) into n from f2_eval_private.actor_scope where day=d and actor<>titular and revoked_at is null and expires_at>clock_timestamp();
 if n<>1 then raise exception 'SHARE_STOP otras_personas=%',n; end if;
 select actor,expires_at into miembro,hasta from f2_eval_private.actor_scope where day=d and actor<>titular and revoked_at is null and expires_at>clock_timestamp();
 if exists(select 1 from f2_eval_private.day_members where day=d) then raise exception 'SHARE_STOP ya_hay_miembros'; end if;
 insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values (d,miembro,titular,'operador',hasta);
end$$;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

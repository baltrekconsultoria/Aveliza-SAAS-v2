-- Deja de compartir la jornada 01/12/2026. No borra filas ni sesiones: cada persona vuelve a la suya.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
update f2_eval_private.day_members set revoked_at=clock_timestamp() where day=date '2026-12-01' and revoked_at is null;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

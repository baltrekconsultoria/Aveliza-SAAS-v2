-- AVZ-CIERRE-06, parte 2: prolonga hasta el 24/03/2027 las autorizaciones de salida ya concedidas, y solo esas:
-- supervisor en 02/12 y 24/12, pesador en 03/12. No crea jornadas ni es una autorización global. La del 23/12 venció
-- antes de esta autorización y no se revive.
-- Reversión (como f2_eval_executor): update f2_eval_private.des_exit_scope set revoked_at=now() where expires_at=timestamptz '2027-03-25 00:00 America/Lima';
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
do $$declare supervisor uuid;pesador uuid;n integer;
begin
 select profile_id into strict supervisor from t2.operational_duties where duty_code='T2_SUPERVISOR' and revoked_at is null and (valid_until is null or valid_until>now());
 select profile_id into strict pesador from t2.operational_duties where duty_code='T2_PESADOR' and revoked_at is null and (valid_until is null or valid_until>now());
 perform set_config('role','f2_eval_executor',true);
 update f2_eval_private.des_exit_scope set expires_at=timestamptz '2027-03-25 00:00 America/Lima'
  where revoked_at is null and ((actor=supervisor and day in (date '2026-12-02',date '2026-12-24')) or (actor=pesador and day=date '2026-12-03'));
 get diagnostics n=row_count;
 perform set_config('role','none',true);
 if n<>3 then raise exception 'CIERRE06_EXIT_UNEXPECTED %',n;end if;
end$$;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;

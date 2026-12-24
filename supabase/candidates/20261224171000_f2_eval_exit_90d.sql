-- AVZ-CIERRE-06, opcional: autorización de salida hasta el 24/03/2027. Se aplica solo con decisión expresa.
-- Supervisor: todas las jornadas hasta esa fecha. Pesador: únicamente la que ya tenía (03/12). Revocable fila por fila.
-- Reversión (como f2_eval_executor): update f2_eval_private.des_exit_scope set revoked_at=now() where expires_at=timestamptz '2027-03-25 00:00 America/Lima';
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
do $$declare supervisor uuid;pesador uuid;until constant timestamptz:=timestamptz '2027-03-25 00:00 America/Lima';
begin
 select profile_id into strict supervisor from t2.operational_duties where duty_code='T2_SUPERVISOR' and revoked_at is null and (valid_until is null or valid_until>now());
 select profile_id into strict pesador from t2.operational_duties where duty_code='T2_PESADOR' and revoked_at is null and (valid_until is null or valid_until>now());
 perform set_config('role','f2_eval_executor',true);
 update f2_eval_private.des_exit_scope set expires_at=until
  where revoked_at is null and expires_at>now() and (actor=supervisor or (actor=pesador and day=date '2026-12-03'));
 insert into f2_eval_private.des_exit_scope(actor,day,expires_at)
  select supervisor,d::date,until from generate_series(date '2026-12-24',date '2027-03-24',interval '1 day') d
  on conflict(actor,day) do nothing;
 perform set_config('role','none',true);
end$$;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;

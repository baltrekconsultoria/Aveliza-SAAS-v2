-- AVZ-CIERRE-06, opcional: prolonga solo las habilitaciones sintéticas QA ya vigentes de la jornada 03/12.
-- No crea recepciones, existencias ni relaciones nuevas, y no las vuelve disponibilidad productiva.
-- Reversión (como f2_eval_executor): en ambas tablas, expires_at=timestamptz '2026-12-25 16:00 America/Lima' donde hoy valga '2027-03-25 00:00 America/Lima'.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
update f2_eval_private.des_qa_receipt_scopes set expires_at=timestamptz '2027-03-25 00:00 America/Lima'
 where day=date '2026-12-03' and expires_at>now() and expires_at<>'infinity';
update f2_eval_private.des_qa_relation_approvals set expires_at=timestamptz '2027-03-25 00:00 America/Lima'
 where day=date '2026-12-03' and expires_at>now() and state<>'revoked';
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;

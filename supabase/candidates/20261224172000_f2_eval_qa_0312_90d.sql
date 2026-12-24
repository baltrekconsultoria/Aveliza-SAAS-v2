-- AVZ-CIERRE-06, parte 3: prolonga hasta el 24/03/2027 las habilitaciones sintéticas existentes del 03/12 (3 recibos y
-- 12 compatibilidades, las que vencían el 25/12 16:00). No crea recepciones, saldos ni relaciones; siguen SYNTHETIC_QA.
-- Reversión (como f2_eval_executor): en ambas tablas, expires_at=timestamptz '2026-12-25 16:00 America/Lima' donde day='2026-12-03'.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
do $$declare receipts integer;relations integer;
begin
 update f2_eval_private.des_qa_receipt_scopes set expires_at=timestamptz '2027-03-25 00:00 America/Lima'
  where day=date '2026-12-03' and expires_at=timestamptz '2026-12-25 16:00 America/Lima';
 get diagnostics receipts=row_count;
 update f2_eval_private.des_qa_relation_approvals set expires_at=timestamptz '2027-03-25 00:00 America/Lima'
  where day=date '2026-12-03' and expires_at=timestamptz '2026-12-25 16:00 America/Lima' and state<>'revoked';
 get diagnostics relations=row_count;
 if receipts<>3 or relations<>12 then raise exception 'CIERRE06_QA_UNEXPECTED % %',receipts,relations;end if;
end$$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;

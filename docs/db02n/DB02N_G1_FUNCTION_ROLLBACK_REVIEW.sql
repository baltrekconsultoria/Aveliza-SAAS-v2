-- DB02N G1 targeted function rollback (NOT a database backup).
-- Use only if deployed patch introduced a regression; TI must review actual drift.
-- Reverses exactly 2 fleet predicates and 1 NULL-mode validator.
-- Atomic; raises exception if target source differs.
DO $restore$
DECLARE
  item text;
  src text;
  upd text;
  original text := 'AND a.end_date IS NULL';
  previous text := 'AND (a.end_date IS NULL OR a.end_date>=current_date)';
  target_oid oid;
BEGIN
  FOREACH item IN ARRAY ARRAY[
      't2.private_subject_eligible(uuid,uuid,text)',
      't2.private_permission_command(uuid,text,jsonb,uuid)'
  ] LOOP
    target_oid := to_regprocedure(item);
    IF target_oid IS NULL THEN RAISE EXCEPTION 'STOP: missing function %',item; END IF;
    src := pg_get_functiondef(target_oid);
    IF (length(src)-length(replace(src,original,'')))/length(original) <> 1 THEN
       RAISE EXCEPTION 'STOP: modified function % drifted',item;
    END IF;
    upd := replace(src,original,previous);
    EXECUTE upd;
  END LOOP;

  item := 't2.private_revoke_preview(uuid,uuid,text)';
  target_oid := to_regprocedure(item);
  IF target_oid IS NULL THEN RAISE EXCEPTION 'STOP: missing revoke preview'; END IF;
  src := pg_get_functiondef(target_oid);
  IF (length(src)-length(replace(src,
    'IF p_mode IS NULL OR p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')',''))) /
    length('IF p_mode IS NULL OR p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')') <> 1 THEN
    RAISE EXCEPTION 'STOP: modified revoke preview drifted';
  END IF;
  upd := replace(src,
    'IF p_mode IS NULL OR p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')',
    'IF p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')');
  EXECUTE upd;
END $restore$;
-- Original versions have the earlier known defects. Do NOT use this as a
-- substitute for an actual full dump or point-in-time recovery.

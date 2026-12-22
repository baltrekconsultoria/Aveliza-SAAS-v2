-- AVZ-INT-04B: a revision conflict must answer the client, not be retried. PostgREST 14.5 (the destination's
-- version) retries SQLSTATE 40001 without end, so a stale save hangs and keeps one connection looping.
-- PT409 is PostgREST's way to return HTTP 409; the message (EVAL_REVISION_CONFLICT) does not change.
-- Self-contained: it can run alone over the installed functions or inside the DES chain before 20261222240000.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);end$$;
do $$declare f record;changed int:=0;begin
 for f in select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','f2_eval_private') and p.prosrc like '%errcode=''40001''%' loop
  execute replace(pg_catalog.pg_get_functiondef(f.oid),'errcode=''40001''','errcode=''PT409''');changed:=changed+1;
 end loop;
 if changed=0 then raise exception 'DES_CONFLICT_STATUS_PREREQUISITE';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

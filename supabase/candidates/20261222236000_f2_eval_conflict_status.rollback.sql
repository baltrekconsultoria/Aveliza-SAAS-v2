-- Restores the previous SQLSTATE. It brings back the endless retry on PostgREST 14.5.
-- Inside the DES chain the save function keeps PT409: it was converted on the hosted project before the chain
-- (22/12/2026), so undoing the chain must not undo that fix.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);end$$;
do $$declare f record;changed int:=0;begin
 for f in select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','f2_eval_private') and p.prosrc like '%errcode=''PT409''%'
     and (p.proname<>'f2_eval_session_save' or pg_catalog.to_regprocedure('public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb)') is null) loop
  execute replace(pg_catalog.pg_get_functiondef(f.oid),'errcode=''PT409''','errcode=''40001''');changed:=changed+1;
 end loop;
 if changed=0 then raise exception 'DES_CONFLICT_STATUS_PREREQUISITE';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

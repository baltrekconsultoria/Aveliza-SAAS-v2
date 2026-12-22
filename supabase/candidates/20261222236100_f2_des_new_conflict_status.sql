-- AVZ-ENTREGA-02: el mismo criterio de 20261222236000 (40001 -> PT409) solo para las funciones DES nuevas. El
-- guardado de sesion ya se corrigio en el destino: aqui no se toca y se comprueba que no cambie.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);end$$;
do $$declare f record;changed int:=0;before text;begin
 before:=pg_catalog.md5(pg_catalog.pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure));
 for f in select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','f2_eval_private') and p.proname<>'f2_eval_session_save' and p.prosrc like '%errcode=''40001''%' loop
  execute replace(pg_catalog.pg_get_functiondef(f.oid),'errcode=''40001''','errcode=''PT409''');changed:=changed+1;
 end loop;
 if changed=0 then raise exception 'DES_CONFLICT_STATUS_PREREQUISITE';end if;
 if before<>pg_catalog.md5(pg_catalog.pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure)) then raise exception 'DES_SESSION_SAVE_CHANGED';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

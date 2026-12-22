-- Devuelve el SQLSTATE anterior solo en las funciones DES; el guardado de sesion conserva PT409.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);end$$;
do $$declare f record;begin
 for f in select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','f2_eval_private') and p.proname<>'f2_eval_session_save' and p.proname not like 'f2\_rut%' and p.proname not like 'rut\_%' and p.prosrc like '%errcode=''PT409''%' loop
  execute replace(pg_catalog.pg_get_functiondef(f.oid),'errcode=''PT409''','errcode=''40001''');
 end loop;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

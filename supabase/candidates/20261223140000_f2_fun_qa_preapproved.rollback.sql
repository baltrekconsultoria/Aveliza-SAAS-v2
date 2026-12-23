-- AVZ-FUN-04D: retira la activacion y la lectura. Conserva las aprobaciones, su estado y la columna de vigencia;
-- desactiva las compatibilidades que salieron de ellas. No toca pesadas, reservas ni historial.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
do $$
declare src text;fn text;
begin
 src:=pg_get_functiondef('public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb)'::regprocedure);
 execute regexp_replace(src,'\s*perform f2_eval_private\.activate_qa_relations\(p_actor,p_day,p_orders,p_lines\);','');
 foreach fn in array array['public.f2_eval_accredit_qa_capture(date,text,text)','public.f2_eval_prepare_qa_excess(date,text,text,text)'] loop
  src:=pg_get_functiondef(fn::regprocedure);
  execute replace(src,'and a.active and a.expires_at>clock_timestamp()','and a.active');
 end loop;
end$$;
update f2_eval_private.des_qa_receipt_scopes s set active=false from f2_eval_private.des_qa_relation_approvals a
 where s.owner=a.owner and s.day=a.day and s.order_id=a.order_id and s.line_id=a.line_id and s.receipt_key=a.receipt_key
  and s.origin_row_id=a.origin_row_id and s.product_ref=a.product_ref and s.category=a.category;
drop function public.f2_eval_qa_relations(date);
drop function f2_eval_private.activate_qa_relations(uuid,date,jsonb,jsonb);
drop function f2_eval_private.qa_norm(text);
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
notify pgrst,'reload schema';
commit;

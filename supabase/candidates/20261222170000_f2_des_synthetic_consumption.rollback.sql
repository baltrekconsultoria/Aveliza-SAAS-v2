-- Refuse reversal while bindings or consumption evidence exists; never erase history.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if to_regprocedure('public.f2_eval_bind_synthetic_source(date,text,uuid)') is not null then raise exception 'DES_ORDINARY_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_synthetic_ordinary_sources) or exists(select 1 from f2_eval_private.des_synthetic_consumptions) or exists(select 1 from f2_eval_private.des_excess_claims where status='consumed') then raise exception 'DES_CONSUMPTION_DATA_PRESENT';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_a_des_synthetic_departure on f2_eval_private.session_current;
reset role;
drop function f2_eval_private.des_synthetic_departure();
do $patch$
declare d text;n text;
begin
 d:=pg_get_functiondef('f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb)'::regprocedure);
 n:=replace(d,'prior.status in (''reserved'',''consumed'')','prior.status=''reserved''');
 n:=replace(n,'receipt_key=s.receipt_key and status in (''reserved'',''consumed'')','receipt_key=s.receipt_key and status=''reserved''');
 n:=replace(n,'select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=s.receipt_key and kind=''ordinary''; if used+p_quantity>receipt_qty','if used+p_quantity>receipt_qty');
 if n=d or position('des_synthetic_consumptions' in n)>0 then raise exception 'DES_CONSUMPTION_CLAIM_ROLLBACK';end if;execute n;
 d:=pg_get_functiondef('f2_eval_private.des_origin_excess_valid(jsonb,text,numeric)'::regprocedure);
 n:=replace(d,'q.status in (''reserved'',''consumed'')','q.status=''reserved''');if n=d then raise exception 'DES_CONSUMPTION_ORIGIN_ROLLBACK';end if;execute n;
 d:=pg_get_functiondef('public.f2_eval_excess_sources(date,text)'::regprocedure);
 n:=replace(d,'-coalesce((select sum(z.quantity) from f2_eval_private.des_synthetic_consumptions z where z.receipt_key=s.receipt_key and z.kind=''ordinary''),0)','');
 n:=replace(n,'q.status in (''reserved'',''consumed'')','q.status=''reserved''');
 if n=d or position('des_synthetic_consumptions' in n)>0 then raise exception 'DES_CONSUMPTION_SOURCE_ROLLBACK';end if;execute n;
end $patch$;
alter table f2_eval_private.des_excess_claims drop constraint des_excess_claims_status_check;
alter table f2_eval_private.des_excess_claims add constraint des_excess_claims_status_check check(status in ('reserved','released'));
drop table f2_eval_private.des_synthetic_consumptions,f2_eval_private.des_synthetic_ordinary_sources;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

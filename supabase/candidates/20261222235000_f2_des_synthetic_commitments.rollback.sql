-- Inside the window reopened by 20261222240000.rollback.sql. Refuses while commitments exist.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if exists(select 1 from f2_eval_private.des_source_commitments) then raise exception 'DES_COMMITMENTS_PRESENT';end if;
end$$;
do $$declare d text;n text;begin
 select pg_get_functiondef('public.f2_eval_excess_sources(date,text)'::regprocedure) into d;
 n:=replace(d,'b.physical_qty-b.reserved_qty-f2_eval_private.des_source_outstanding(b.id),','b.physical_qty-b.reserved_qty,');
 if n=d then raise exception 'DES_COMMITMENT_PATCH';end if;
 execute n;
end$$;
drop trigger f2_des_source_commitment on t2.inventory_buckets;
drop table f2_eval_private.des_source_commitments;
drop function f2_eval_private.des_source_commitment_guard(),f2_eval_private.des_source_outstanding(uuid);
commit;

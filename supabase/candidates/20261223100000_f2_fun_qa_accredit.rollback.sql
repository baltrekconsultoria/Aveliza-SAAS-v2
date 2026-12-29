-- Reverse only before QA scopes have been provisioned; source and reservation history are never deleted here.
begin; set local lock_timeout='5s'; set local statement_timeout='30s';
do $$begin if exists(select 1 from f2_eval_private.des_qa_receipt_scopes) then raise exception 'FUN04_QA_SCOPES_EXIST';end if;end$$;
drop function public.f2_eval_accredit_qa_capture(date,text,text);
drop table f2_eval_private.des_qa_receipt_scopes;
commit;

begin;set local lock_timeout='5s';set local statement_timeout='30s';
drop function public.f2_eval_prepare_qa_excess(date,text,text,text);
commit;

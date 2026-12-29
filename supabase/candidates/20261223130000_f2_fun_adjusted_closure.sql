-- FUN-04C: snapshot the last operational target at closure without changing the original assignment.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regclass('f2_eval_private.des_operational_adjustments') is null then raise exception 'FUN04C_PREREQUISITE';end if;end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.des_fun04c_saved_definition(definition text not null);
alter table f2_eval_private.des_fun04c_saved_definition enable row level security;
revoke all on f2_eval_private.des_fun04c_saved_definition from public,anon,authenticated,service_role;
do $patch$
declare d text;n text;old text;new text;
begin
 d:=pg_get_functiondef('public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb)'::regprocedure);
 insert into f2_eval_private.des_fun04c_saved_definition values(d);
 n:=replace(d,'diff numeric; reason text;','diff numeric; reason text; target_qty numeric;');
 old:=$old$diff:=loaded-(plan->>'crates')::numeric;reason:=nullif(btrim(p_reasons->>(plan->>'id')),'');$old$;
 new:=$new$diff:=loaded-(plan->>'crates')::numeric;target_qty:=coalesce((select a.new_crates from f2_eval_private.des_operational_adjustments a where a.owner=owner_id and a.day=p_day and a.assignment_id=plan->>'id' order by a.revision desc limit 1),(plan->>'crates')::numeric);reason:=nullif(btrim(p_reasons->>(plan->>'id')),'');$new$;
 n:=replace(n,old,new);
 n:=replace(n,'if diff<>0 and (reason is null or length(reason)>500)', 'if (diff<>0 or loaded<>target_qty) and (reason is null or length(reason)>500)');
 n:=replace(n,$old$'assigned',(plan->>'crates')::numeric,'loaded',loaded$old$,$new$'assigned',(plan->>'crates')::numeric,'operationalTarget',target_qty,'targetDifference',loaded-target_qty,'loaded',loaded$new$);
 n:=replace(n,'case when diff<>0 then reason else null end','case when diff<>0 or loaded<>target_qty then reason else null end');
 if n=d or position('target_qty numeric;' in n)=0 or position('operationalTarget' in n)=0 or position('if (diff<>0 or loaded<>target_qty)' in n)=0 or position('targetDifference' in n)=0 or position('target_qty:=coalesce(' in n)=0 or position('case when diff<>0 or loaded<>target_qty' in n)=0 then raise exception 'FUN04C_CLOSE_DRIFT';end if;
 execute n;
end $patch$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;

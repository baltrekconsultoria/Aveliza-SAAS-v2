-- Vuelta atras de 20261216200000. Las sesiones se conservan; vuelve la validacion de 20261216150000.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create or replace function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_annulments(previous,new.payload);
 perform f2_eval_private.validate_records(previous,new.payload);
 perform f2_eval_private.validate_origins(previous,new.payload);
 perform f2_eval_private.require_bambues_origins(previous,new.payload);
 return new;
end $$;
drop function f2_eval_private.validate_records_rf30(jsonb,jsonb,boolean);
drop function f2_eval_private.supervisor_allowed(uuid,date);
drop table f2_eval_private.supervisor_scope;
drop function public.f2_eval_days();

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

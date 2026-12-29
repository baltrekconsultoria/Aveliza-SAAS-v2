-- Vuelta atras de 20261216100000. Las sesiones guardadas se conservan; las anulaciones dejan de excluirse.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create or replace function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_origins(previous,new.payload);
 perform f2_eval_private.require_bambues_origins(previous,new.payload);
 return new;
end $$;

do $patch$
declare d text;
begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 execute replace(d,' and not f2_eval_private.annulled(p_payload,x->>''id'')','');
 d:=pg_get_functiondef('f2_eval_private.validate_origins(jsonb,jsonb)'::regprocedure);
 execute replace(d,' and not f2_eval_private.annulled(p_new,x->>''id'')','');
end $patch$;
drop function f2_eval_private.validate_annulments(jsonb,jsonb);
drop function f2_eval_private.annulled(jsonb,text);

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

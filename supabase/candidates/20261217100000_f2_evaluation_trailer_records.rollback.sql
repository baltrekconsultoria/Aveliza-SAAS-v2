-- Retira la proteccion de registros por trailer. No modifica sesiones.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger if exists f2_eval_trailer_records on f2_eval_private.session_current;
drop function if exists f2_eval_private.trailer_records_trigger();
drop function if exists f2_eval_private.trailer_event_valid(jsonb);
drop function if exists f2_eval_private.trailer_guide_valid(jsonb);
drop function if exists f2_eval_private.trailer_mix_valid(jsonb);
drop function if exists f2_eval_private.trailer_number_valid(jsonb,text);
drop function if exists f2_eval_private.trailer_text_valid(jsonb,int,boolean);
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

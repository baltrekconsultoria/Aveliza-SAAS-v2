-- Restituye la ventana fija y retira la apertura de jornada. Las jornadas y miembros creados se conservan
-- (revocarlos por persona si corresponde).
begin;
do $$
declare f regprocedure;
begin
 foreach f in array array['public.p07_verified_order_scope_v1(date,text)'::regprocedure,'public.p07_verified_order_granted_ids_v1(date,text)'::regprocedure] loop
  execute replace(pg_get_functiondef(f),'between date ''2026-11-01'' and (statement_timestamp() at time zone ''America/Lima'')::date+7','between date ''2026-11-01'' and date ''2026-12-07''');
 end loop;
 execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);
 execute 'set local role f2_eval_executor';
 execute 'drop function public.f2_eval_open_day(date)';
 execute 'reset role';
 execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);
end$$;
drop function public.f2_t2_duty_holders();
-- Restituye la restriccion para filas nuevas; las posteriores a la ventana se conservan sin efecto de lectura.
alter table p07_verified_scope.order_grants drop constraint order_grants_delivery_date_floor;
alter table p07_verified_scope.order_grants add constraint order_grants_delivery_date_check
 check (delivery_date>=date '2026-11-01' and delivery_date<=date '2026-12-07') not valid;
commit;

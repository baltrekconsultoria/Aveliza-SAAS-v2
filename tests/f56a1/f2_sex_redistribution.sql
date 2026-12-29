-- Redistribucion M/H (incluido desde evaluation_order_limits.sql): cada intento se deshace.
set role service_role;
select public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','["sx"]','[{"orderId":"sx","lineId":"l","unit":"JABAS","male":3,"female":2}]');
reset role;
alter table f2_eval_private.session_current disable trigger user;
alter table f2_eval_private.session_current enable trigger f2_eval_order_limits;
create function public.t_sex(male int,female int,quantity int default 0,modified numeric default null,diff numeric default null) returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','',true);
 update f2_eval_private.session_current set payload=jsonb_set(payload,'{gridDistribution}',case when modified is null then '{}'::jsonb
   else jsonb_build_object('confirmed',jsonb_build_array(jsonb_build_object('orderId','sx','lineId','l','original',5,'modified',modified,'difference',coalesce(diff,modified-5),'by','op','at','2026-12-17T10:00:00Z'))) end
  ||jsonb_build_object('sequence','[]'::jsonb,'cells',jsonb_build_array(
   jsonb_build_object('orderId','sx','lineId','l','supplier','S','part','male','amount',male),
   jsonb_build_object('orderId','sx','lineId','l','supplier','T','part','female','amount',female),
   jsonb_build_object('orderId','sx','lineId','l','supplier','S','part','quantity','amount',quantity))))
  where actor='70000000-0000-4000-8000-000000000001' and day='2026-12-01';
 if not found then return 'SIN_SESION'; end if;
 raise exception 'ACEPTA';
exception when others then return sqlerrm;
end$$;
do $$begin if public.t_sex(4,1)<>'EVAL_ORDER_LIMIT' then raise exception 'SEX_BEFORE_FAIL %',public.t_sex(4,1); end if;end$$;
\ir ../../supabase/candidates/20261217200000_f2_evaluation_sex_redistribution.sql
do $$declare got text; begin
 -- Superar el total sin confirmacion se rechaza; con confirmacion exacta se acepta; con una diferencia que no corresponde, no.
 got:=concat_ws(' ',public.t_sex(4,1),public.t_sex(0,5),public.t_sex(4,2),public.t_sex(6,0),public.t_sex(3,2,1),public.t_sex(-1,2),
  public.t_sex(4,2,0,6),public.t_sex(6,0,0,6),public.t_sex(4,2,0,6,2),public.t_sex(4,2,0,7),public.t_sex(3,2,0,5),
  -- A la baja: sin confirmar se rechaza; confirmado (diferencia negativa) se acepta; con diferencia que no corresponde, no.
  public.t_sex(2,2),public.t_sex(2,2,0,4),public.t_sex(0,0),public.t_sex(0,0,0,0),public.t_sex(2,2,0,4,-2));
 if got<>'ACEPTA ACEPTA EVAL_ORDER_UNCONFIRMED EVAL_ORDER_UNCONFIRMED EVAL_ORDER_LIMIT EVAL_ORDER_LIMIT ACEPTA ACEPTA EVAL_ORDER_UNCONFIRMED EVAL_ORDER_UNCONFIRMED ACEPTA EVAL_ORDER_UNCONFIRMED ACEPTA EVAL_ORDER_UNCONFIRMED ACEPTA EVAL_ORDER_UNCONFIRMED' then raise exception 'SEX_REDISTRIBUTION_FAIL %',got; end if;
 raise notice 'SEX_REDISTRIBUTION_PASS %',got;
end$$;
\ir ../../supabase/candidates/20261217200000_f2_evaluation_sex_redistribution.rollback.sql
do $$begin if public.t_sex(4,1)<>'EVAL_ORDER_LIMIT' then raise exception 'SEX_ROLLBACK_FAIL'; end if; raise notice 'SEX_ROLLBACK_PASS';end$$;
alter table f2_eval_private.session_current enable trigger user;
drop function public.t_sex(int,int,int,numeric,numeric);

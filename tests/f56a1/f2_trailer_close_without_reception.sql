-- Cierre de trailer sin recepcion (20261217310000): sobre los registros por trailer (20261217100000), cada intento se deshace.
reset role; reset session authorization;
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.sql
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=payload-'trailerEvents';
alter table f2_eval_private.session_current enable trigger f2_eval_trailer_records;
create function public.t_trailer(events jsonb) returns text language plpgsql as $$
begin
 update f2_eval_private.session_current set payload=jsonb_set(payload,'{trailerEvents}',events)
  where actor='70000000-0000-4000-8000-000000000001' and day='2026-12-01';
 if not found then return 'SIN_SESION'; end if;
 raise exception 'ACEPTA';
exception when others then return case when sqlerrm='ACEPTA' then 'OK' else sqlerrm end;
end$$;
create function public.t_close(received jsonb) returns jsonb language sql as $$
 select jsonb_build_object('type','close','routeId','r1','route','R-1','at','t','supplier','S','plate','X','driver','D',
  'guide',jsonb_build_object('number','','grossKg',null,'netKg',null),
  'lines',jsonb_build_array(jsonb_build_object('product','P','programmed',5,'declared',0,'received',received,'mix','[]'::jsonb,'density',8,'priceCategory',null)))
$$;
-- Antes: el cierre sin cantidad recibida se rechaza.
do $$begin if public.t_trailer(jsonb_build_array(public.t_close('null'::jsonb)))<>'EVAL_TRAILER' then raise exception 'CLOSE_NULL_BEFORE_FAIL'; end if;end$$;
\ir ../../supabase/candidates/20261217310000_f2_trailer_close_without_reception.sql
do $$
declare got text; later jsonb:='{"type":"guide","routeId":"r1","route":"R-1","at":"t","number":"7","grossKg":4.5,"netKg":null}';
begin
 got:=concat_ws(' ',
  public.t_trailer(jsonb_build_array(public.t_close('null'::jsonb))),
  public.t_trailer(jsonb_build_array(public.t_close('5'::jsonb))),
  public.t_trailer(jsonb_build_array(public.t_close('0'::jsonb))),
  public.t_trailer(jsonb_build_array(public.t_close('-1'::jsonb))),
  public.t_trailer(jsonb_build_array(public.t_close('1.5'::jsonb))),
  public.t_trailer(jsonb_build_array(public.t_close('"5"'::jsonb))),
  public.t_trailer(jsonb_build_array(public.t_close('null'::jsonb),later)));
 if got<>'OK OK OK EVAL_TRAILER EVAL_TRAILER EVAL_TRAILER EVAL_TRAILER_CLOSED' then raise exception 'CLOSE_WITHOUT_RECEPTION_FAIL %',got; end if;
 raise notice 'CLOSE_WITHOUT_RECEPTION_PASS %',got;
end$$;
\ir ../../supabase/candidates/20261217310000_f2_trailer_close_without_reception.rollback.sql
do $$begin if public.t_trailer(jsonb_build_array(public.t_close('null'::jsonb)))<>'EVAL_TRAILER' or public.t_trailer(jsonb_build_array(public.t_close('5'::jsonb)))<>'OK' then raise exception 'CLOSE_WITHOUT_RECEPTION_ROLLBACK_FAIL'; end if; raise notice 'CLOSE_WITHOUT_RECEPTION_ROLLBACK_PASS';end$$;
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.rollback.sql
alter table f2_eval_private.session_current enable trigger user;
drop function public.t_trailer(jsonb);
drop function public.t_close(jsonb);

-- Comprobacion posterior a la instalacion. Ejecutar como una sola sentencia: SIEMPRE termina en error para que
-- nada quede guardado. Correcto: VERIFY_OK. No toca sesiones: ejercita la funcion instalada sobre una tabla temporal.
do $$
declare
 r text:=''; step text;
 a text:='{"type":"received","routeId":"r1","route":"R-1","at":"t","reason":"","lines":[{"product":"P","crates":5}]}';
 m text:='{"type":"mix","routeId":"r1","route":"R-1","at":"t","product":"P","mix":[{"type":"JA","crates":3},{"type":"BA","crates":null}]}';
 c text:='{"type":"close","routeId":"r1","route":"R-1","at":"t","supplier":"S","plate":"X","driver":"D","guide":{"number":"","grossKg":null,"netKg":null},"lines":[{"product":"P","programmed":5,"declared":0,"received":5,"mix":[],"density":8,"priceCategory":null}]}';
 b text:='{"type":"guide","routeId":"r2","route":"R-2","at":"t","number":"7","grossKg":4,"netKg":3}';
 cases text[];
begin
 if not exists(select 1 from pg_trigger where tgrelid='f2_eval_private.session_current'::regclass
   and tgname='f2_eval_trailer_records' and tgenabled='O') then raise exception 'VERIFY_FAIL sin_disparador'; end if;
 -- Permiso temporal para usar la funcion; se deshace con el resto al terminar.
 execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);
 set local role f2_eval_executor;
 create temporary table verify_trailer(payload jsonb) on commit drop;
 create trigger verify_trailer before insert or update on verify_trailer
  for each row execute function f2_eval_private.trailer_records_trigger();
 insert into verify_trailer values (('{"trailerEvents":['||a||','||m||','||c||']}')::jsonb);
 cases:=array[
  '{"trailerEvents":['||a||','||m||','||c||','||a||']}',  -- registrar sobre un trailer cerrado
  '{"trailerEvents":['||a||','||m||','||c||','||c||']}',  -- cerrar dos veces
  '{"trailerEvents":['||a||','||m||']}',                  -- quitar el cierre
  '{"trailerEvents":['||c||','||m||','||a||']}',          -- reordenar lo cerrado
  '{}',                                                   -- perder los registros
  '{"trailerEvents":['||a||','||m||','||c||',{"type":"guide","routeId":"r2"}]}',  -- registro mal formado
  '{"trailerEvents":['||a||','||m||','||c||','||b||']}'   -- otro trailer abierto sigue admitiendo registros
 ];
 foreach step in array cases loop
  begin
   update verify_trailer set payload=step::jsonb; r:=r||'ACEPTA ';
  exception when check_violation then r:=r||sqlerrm||' ';
  end;
 end loop;
 if r<>'EVAL_TRAILER_CLOSED EVAL_TRAILER_CLOSED EVAL_TRAILER_HISTORY EVAL_TRAILER_HISTORY EVAL_TRAILER_HISTORY EVAL_TRAILER ACEPTA ' then
  raise exception 'VERIFY_FAIL %',r; end if;
 raise exception 'VERIFY_OK %',r;
end$$;

-- Evaluacion (decision funcional del 17/12): un trailer puede cerrarse sin recepcion registrada. La linea cerrada
-- admite received nulo ("sin recepcion"); nunca se copia lo programado. Un trailer cerrado sigue sin admitir
-- registros ni reapertura, y el resto de la validacion no cambia. Requiere 20261217100000. NO INSTALADO.
-- La pantalla lo usa con VITE_F2_CLOSE_WITHOUT_RECEPTION=true. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create or replace function f2_eval_private.trailer_event_valid(e jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare kind text; l jsonb;
begin
 if coalesce(jsonb_typeof(e),'')<>'object' then return false; end if;
 if not (f2_eval_private.trailer_text_valid(e->'routeId',64,true) and f2_eval_private.trailer_text_valid(e->'route',200,true)
   and f2_eval_private.trailer_text_valid(e->'at',40,true)) then return false; end if;
 if e->'by' is not null and not f2_eval_private.trailer_text_valid(e->'by',64,true) then return false; end if;
 kind:=coalesce(e->>'type','');
 if kind='guide' then return f2_eval_private.trailer_guide_valid(e); end if;
 if kind='mix' then return f2_eval_private.trailer_text_valid(e->'product',200,true) and f2_eval_private.trailer_mix_valid(e->'mix'); end if;
 if kind not in ('received','close') then return false; end if;
 if kind='received' and not f2_eval_private.trailer_text_valid(e->'reason',200,false) then return false; end if;
 if kind='close' and not (f2_eval_private.trailer_text_valid(e->'supplier',200,false) and f2_eval_private.trailer_text_valid(e->'plate',200,false)
   and f2_eval_private.trailer_text_valid(e->'driver',200,false) and f2_eval_private.trailer_guide_valid(e->'guide')) then return false; end if;
 if coalesce(jsonb_typeof(e->'lines'),'')<>'array' then return false; end if;
 if jsonb_array_length(e->'lines') not between 1 and 20 then return false; end if;
 for l in select value from jsonb_array_elements(e->'lines') loop
  if not f2_eval_private.trailer_text_valid(l->'product',200,true) then return false; end if;
  if kind='received' then
   if not f2_eval_private.trailer_number_valid(l->'crates','count') then return false; end if;
  elsif not (f2_eval_private.trailer_number_valid(l->'programmed','optional') and f2_eval_private.trailer_number_valid(l->'declared','count')
    and f2_eval_private.trailer_number_valid(l->'received','optional') and f2_eval_private.trailer_mix_valid(l->'mix')
    and f2_eval_private.trailer_number_valid(l->'density','optional') and f2_eval_private.trailer_number_valid(l->'priceCategory','optional')) then
   return false;
  end if;
  -- "optional" acepta nulo y cualquier numero; una cantidad recibida presente debe ser un conteo valido.
  if kind='close' and jsonb_typeof(l->'received')<>'null' and not f2_eval_private.trailer_number_valid(l->'received','count') then return false; end if;
 end loop;
 return true;
end$$;

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option))
  then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;

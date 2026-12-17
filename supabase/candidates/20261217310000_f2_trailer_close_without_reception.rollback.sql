-- Restaura la validacion anterior: el cierre exige una cantidad recibida por linea. Los cierres sin recepcion ya
-- guardados quedan en el historial (solo se agrega) y siguen leyendose; los nuevos se rechazan.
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
    and f2_eval_private.trailer_number_valid(l->'received','count') and f2_eval_private.trailer_mix_valid(l->'mix')
    and f2_eval_private.trailer_number_valid(l->'density','optional') and f2_eval_private.trailer_number_valid(l->'priceCategory','optional')) then
   return false;
  end if;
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

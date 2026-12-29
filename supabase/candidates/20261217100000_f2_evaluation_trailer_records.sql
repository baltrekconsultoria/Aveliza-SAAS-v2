-- Evaluacion: los registros por trailer (recepcion, jabas, guia y cierre) solo se agregan, un trailer cerrado no
-- admite registros nuevos y cada registro nuevo debe tener la forma que la pantalla sabe leer (una historia que solo
-- se agrega no podria corregir uno mal formado). Misma regla que src/f2Live/trailerRecords.ts. No define reapertura,
-- no modifica filas existentes y no escribe en T1. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create function f2_eval_private.trailer_text_valid(v jsonb,p_max int,p_required boolean) returns boolean
language sql immutable set search_path='' as $$
 select case when coalesce(jsonb_typeof(v),'')<>'string' then false
  else length(v#>>'{}')<=p_max and (not p_required or btrim(v#>>'{}')<>'') end
$$;

-- kind: 'count' entero de jabas; 'kg' peso opcional; 'optional' numero o nulo.
create function f2_eval_private.trailer_number_valid(v jsonb,kind text) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='null' then kind<>'count'
  when coalesce(jsonb_typeof(v),'')<>'number' then false
  when kind='count' then (v#>>'{}') ~ '^[0-9]{1,6}$'
  when kind='kg' then (v#>>'{}')::numeric>=0 and (v#>>'{}')::numeric<10000000
  else true end
$$;

create function f2_eval_private.trailer_mix_valid(v jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare c jsonb;
begin
 if coalesce(jsonb_typeof(v),'')<>'array' then return false; end if;
 if jsonb_array_length(v)>20 then return false; end if;
 for c in select value from jsonb_array_elements(v) loop
  if not f2_eval_private.trailer_text_valid(c->'type',20,true) then return false; end if;
  if jsonb_typeof(c->'crates') is distinct from 'null' and not f2_eval_private.trailer_number_valid(c->'crates','count') then return false; end if;
  if c->'crates' is null then return false; end if;
 end loop;
 return true;
end$$;

create function f2_eval_private.trailer_guide_valid(v jsonb) returns boolean
language sql immutable set search_path='' as $$
 select f2_eval_private.trailer_text_valid(v->'number',40,false)
  and f2_eval_private.trailer_number_valid(v->'grossKg','kg') and f2_eval_private.trailer_number_valid(v->'netKg','kg')
$$;

create function f2_eval_private.trailer_event_valid(e jsonb) returns boolean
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

create function f2_eval_private.trailer_records_trigger() returns trigger
language plpgsql set search_path='' as $$
declare before jsonb:='[]'::jsonb; after jsonb:=coalesce(new.payload->'trailerEvents','[]'::jsonb); kept int; i int;
begin
 if tg_op='UPDATE' then before:=coalesce(old.payload->'trailerEvents','[]'::jsonb); end if;
 if jsonb_typeof(after)<>'array' then raise exception 'EVAL_TRAILER' using errcode='23514'; end if;
 if jsonb_array_length(after)>2000 then raise exception 'EVAL_TRAILER' using errcode='23514'; end if;
 kept:=jsonb_array_length(before);
 if jsonb_array_length(after)<kept then raise exception 'EVAL_TRAILER_HISTORY' using errcode='23514'; end if;
 for i in 0..kept-1 loop
  if after->i is distinct from before->i then raise exception 'EVAL_TRAILER_HISTORY' using errcode='23514'; end if;
 end loop;
 for i in kept..jsonb_array_length(after)-1 loop
  if f2_eval_private.trailer_event_valid(after->i) is distinct from true then raise exception 'EVAL_TRAILER' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(after) with ordinality e(x,n)
     where n<=i and x->>'type'='close' and x->>'routeId'=after->i->>'routeId') then
   raise exception 'EVAL_TRAILER_CLOSED' using errcode='23514'; end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.trailer_text_valid(jsonb,int,boolean),f2_eval_private.trailer_number_valid(jsonb,text),
 f2_eval_private.trailer_mix_valid(jsonb),f2_eval_private.trailer_guide_valid(jsonb),f2_eval_private.trailer_event_valid(jsonb),
 f2_eval_private.trailer_records_trigger() from public,anon,authenticated;
create trigger f2_eval_trailer_records before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.trailer_records_trigger();

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;

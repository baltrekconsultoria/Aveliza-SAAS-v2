-- Evaluacion: anulacion de pesadas. La captura se conserva intacta; la anulacion se registra aparte,
-- no se puede retirar y deja de contar para los limites de la asignacion y del origen.
-- No crea movimientos, stock ni escrituras sobre T1. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create function f2_eval_private.annulled(p jsonb,p_capture text) returns boolean
language sql immutable set search_path='' as $$
 select exists(select 1 from jsonb_array_elements(coalesce(p->'annulments','[]'::jsonb)) x where x->>'captureId'=p_capture)
$$;

create function f2_eval_private.validate_annulments(p_old jsonb,p_new jsonb) returns void
language plpgsql set search_path='' as $$
declare a jsonb; list jsonb:=coalesce(p_new->'annulments','[]'::jsonb);
begin
 if jsonb_typeof(list)<>'array' or jsonb_array_length(list)>2000 then raise exception 'EVAL_INVALID_ANNULMENT' using errcode='22023'; end if;
 if (select count(*)<>count(distinct x->>'captureId') from jsonb_array_elements(list) x) then raise exception 'EVAL_INVALID_ANNULMENT' using errcode='22023'; end if;
 for a in select value from jsonb_array_elements(list) loop
  if jsonb_typeof(a)<>'object' or jsonb_typeof(a->'captureId') is distinct from 'string' or jsonb_typeof(a->'at') is distinct from 'string'
     or jsonb_typeof(a->'reason') is distinct from 'string' or btrim(a->>'reason')='' or length(a->>'reason')>200
     or not exists(select 1 from jsonb_array_elements(p_new->'captures') c where c->>'id'=a->>'captureId') then
   raise exception 'EVAL_INVALID_ANNULMENT' using errcode='22023';
  end if;
 end loop;
 for a in select value from jsonb_array_elements(coalesce(p_old->'annulments','[]'::jsonb)) loop
  if not exists(select 1 from jsonb_array_elements(list) x where x=a) then raise exception 'EVAL_ANNULMENT_IMMUTABLE' using errcode='23514'; end if;
 end loop;
end $$;

create or replace function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_annulments(previous,new.payload);
 perform f2_eval_private.validate_origins(previous,new.payload);
 perform f2_eval_private.require_bambues_origins(previous,new.payload);
 return new;
end $$;
revoke all on function f2_eval_private.annulled(jsonb,text),f2_eval_private.validate_annulments(jsonb,jsonb) from public,anon,authenticated;

-- Unico cambio en los limites: las capturas anuladas no suman.
do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'x where x->>''assignmentId''=c->>''assignmentId'';','x where x->>''assignmentId''=c->>''assignmentId'' and not f2_eval_private.annulled(p_payload,x->>''id'');');
 if n=d then raise exception 'EVAL_PATCH_NOT_APPLIED'; end if;
 execute n;
 d:=pg_get_functiondef('f2_eval_private.validate_origins(jsonb,jsonb)'::regprocedure);
 n:=replace(d,'x where x->>''originId''=c->>''originId'';','x where x->>''originId''=c->>''originId'' and not f2_eval_private.annulled(p_new,x->>''id'');');
 if n=d then raise exception 'EVAL_PATCH_NOT_APPLIED'; end if;
 execute n;
end $patch$;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

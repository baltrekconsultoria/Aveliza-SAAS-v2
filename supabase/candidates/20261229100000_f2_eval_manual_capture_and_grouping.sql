-- Evaluacion PES-F2 bloque B (B1, B2, B4). CANDIDATO: no aplicado en remoto.
-- (1) Peso digitado a mano como origen propio, con motivo y autor; (2) pesada sin jaba (SE) por unidades, sin tara;
-- (3) autor de la pesada y de la anulacion igual al de la sesion que guarda; (4) registro nuevo con grupo homogeneo
-- (pedido, linea, camion y origen). Requiere 20261215240000, 20261216100000, 20261216240000 y 20261228100000.
-- No crea habilitaciones, movimientos, stock ni escrituras sobre T1. Ejecutar completo en una transaccion.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.capture_source_allowed(jsonb,jsonb,uuid,date)') is null
  or to_regprocedure('f2_eval_private.capture_net_trigger()') is null
  or to_regprocedure('f2_eval_private.annulled(jsonb,text)') is null then raise exception 'EVAL_PREREQUISITE'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create or replace function f2_eval_private.capture_source_allowed(c jsonb,p_old jsonb,p_actor uuid,p_day date) returns boolean
language plpgsql set search_path='' as $$
declare e jsonb:=c->'physical'; m jsonb:=c->'manual';
begin
 if c->>'source' is distinct from 'manual' and c ? 'manual' then return false; end if;
 if c->>'source'='simulator' then return not (c ? 'physical'); end if;
 if c->>'source'='manual' then
  return not (c ? 'physical') and c->>'scaleId'='MANUAL' and jsonb_typeof(m) is not distinct from 'object'
    and jsonb_typeof(m->'reason') is not distinct from 'string' and btrim(m->>'reason')<>'' and length(m->>'reason')<=200
    and coalesce(c->>'capturedBy','')<>'' and jsonb_typeof(c->'gross') is not distinct from 'number'
    and (c->>'gross')::numeric>0 and (c->>'gross')::numeric<=500;
 end if;
 if c->>'source' is distinct from 'hardware' or jsonb_typeof(e) is distinct from 'object' then return false; end if;
 if e->>'stability' is distinct from 'not_verified' or e->'operatorConfirmed' is distinct from 'true'::jsonb
    or jsonb_typeof(e->'readingAt') is distinct from 'string' or jsonb_typeof(e->'samples') is distinct from 'number'
    or jsonb_typeof(e->'spreadKg') is distinct from 'number' or jsonb_typeof(c->'gross') is distinct from 'number'
    or coalesce(c->>'scaleId','') not in ('BAL-01','BAL-02','BAL-03') then return false; end if;
 if (e->>'samples')::numeric<6 or (e->>'spreadKg')::numeric<0 or (e->>'spreadKg')::numeric>0.2000001
    or (c->>'gross')::numeric<=0 or (c->>'gross')::numeric>500 then return false; end if;
 -- Una captura fisica ya persistida se conserva aunque la habilitacion termine.
 if exists(select 1 from jsonb_array_elements(coalesce(p_old->'captures','[]'::jsonb)) x where x=c) then return true; end if;
 return exists(select 1 from f2_eval_private.hardware_scope s where s.actor=p_actor and s.day=p_day
   and s.revoked_at is null and s.expires_at>clock_timestamp());
end $$;

-- El neto lo determina el servidor: bruto - jabas x tara. Sin jaba: 0 jabas, tara 0 y unidades informadas.
create or replace function f2_eval_private.capture_net_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; c jsonb; loose boolean;
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 for c in
  select x from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) x
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'captures','[]'::jsonb)) prev where prev=x)
 loop
  if jsonb_typeof(c->'crates') is distinct from 'number' or jsonb_typeof(c->'tarePerCrate') is distinct from 'number'
     or jsonb_typeof(c->'gross') is distinct from 'number' or jsonb_typeof(c->'net') is distinct from 'number' then
   raise exception 'EVAL_NET' using errcode='23514'; end if;
  loose:=c->>'crate' is not distinct from 'SE';
  if (c->>'crates')::numeric<>trunc((c->>'crates')::numeric) or (c->>'tarePerCrate')::numeric<0 or (c->>'net')::numeric<=0
     or abs((c->>'gross')::numeric-(c->>'crates')::numeric*(c->>'tarePerCrate')::numeric-(c->>'net')::numeric)>0.01 then
   raise exception 'EVAL_NET' using errcode='23514'; end if;
  if not loose and (c->>'crates')::numeric<1 then raise exception 'EVAL_NET' using errcode='23514'; end if;
  if loose then
   if (c->>'crates')::numeric<>0 or (c->>'tarePerCrate')::numeric<>0 or jsonb_typeof(c->'units') is distinct from 'number' then
    raise exception 'EVAL_UNITS' using errcode='23514'; end if;
   if (c->>'units')::numeric<1 or (c->>'units')::numeric<>trunc((c->>'units')::numeric) or coalesce(c->>'capturedBy','')='' then
    raise exception 'EVAL_UNITS' using errcode='23514'; end if;
  end if;
 end loop;
 return new;
end$$;

create function f2_eval_private.capture_trace_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; x jsonb; g jsonb; me text:=nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub';
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 old_payload:=coalesce(old_payload,'{}'::jsonb);
 -- Autor verificado en servidor: una pesada o anulacion nueva no puede atribuirse a otra persona.
 for x in
  select n from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) n
   where n ? 'capturedBy' and not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'captures','[]'::jsonb)) p where p=n)
 loop
  if x->>'capturedBy' is distinct from me then raise exception 'EVAL_ACTOR' using errcode='23514'; end if;
 end loop;
 for x in
  select n from jsonb_array_elements(coalesce(new.payload->'annulments','[]'::jsonb)) n
   where n ? 'by' and not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'annulments','[]'::jsonb)) p where p=n)
 loop
  if x->>'by' is distinct from me then raise exception 'EVAL_ACTOR' using errcode='23514'; end if;
 end loop;
 -- Registro nuevo con grupo: todas sus pesadas son del mismo pedido, linea, camion y origen.
 for x in
  select n from jsonb_array_elements(coalesce(new.payload->'lists','[]'::jsonb)) n
   where n ? 'group' and not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'lists','[]'::jsonb)) p where p=n)
 loop
  g:=x->'group';
  if g->>'day' is distinct from new.day::text or exists(
    select 1 from jsonb_array_elements_text(x->'captureIds') i
     where not exists(select 1 from jsonb_array_elements(new.payload->'captures') c where c->>'id'=i
       and c->>'orderId'=g->>'orderId' and c->>'lineId'=g->>'lineId' and c->>'trailer'=g->>'trailer'
       and coalesce(c->>'originId','')=coalesce(g->>'originId',''))) then
   raise exception 'EVAL_LIST_GROUP' using errcode='23514';
  end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.capture_trace_trigger() from public,anon,authenticated;
create trigger f2_eval_capture_trace before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.capture_trace_trigger();

-- Unico cambio en el guardado: una pesada sin jaba admite 0 jabas.
do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'or (c->>''crates'')::numeric<1 or trunc((c->>''crates'')::numeric)','or (c->>''crates'')::numeric<(case when c->>''crate''=''SE'' then 0 else 1 end) or trunc((c->>''crates'')::numeric)');
 if n=d then raise exception 'EVAL_PATCH_NOT_APPLIED'; end if;
 execute n;
end $patch$;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;

-- Evaluacion: permiso de Supervisor Logistico (RF-30), instalado sin asignar a ninguna persona,
-- y controles de duplicidad y coherencia de recepcion, devoluciones y cierres.
-- No crea habilitaciones, movimientos, stock productivo ni escrituras sobre T1. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create table f2_eval_private.supervisor_scope(
 actor uuid not null, day date not null, expires_at timestamptz not null, revoked_at timestamptz,
 primary key(actor,day)
);
alter table f2_eval_private.supervisor_scope enable row level security;
revoke all on f2_eval_private.supervisor_scope from public,anon,authenticated;

create function f2_eval_private.supervisor_allowed(p_actor uuid,p_day date) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from f2_eval_private.supervisor_scope s where s.actor=p_actor and s.day=p_day
   and s.revoked_at is null and s.expires_at>clock_timestamp())
$$;

create function f2_eval_private.validate_records_rf30(p_old jsonb,p_new jsonb,p_supervisor boolean) returns void
language plpgsql set search_path='' as $$
declare k text; x jsonb; old jsonb:=coalesce(p_old,'{}'::jsonb);
begin
 foreach k in array array['lists','loadClosures','receptions','receptionAnnulments','receptionClosures','stockCounts','returns','returnArrivals'] loop
  if jsonb_typeof(coalesce(p_new->k,'[]'::jsonb))<>'array' or jsonb_array_length(coalesce(p_new->k,'[]'::jsonb))>2000
     or exists(select 1 from f2_eval_private.list(p_new,k) e where jsonb_typeof(e)<>'object') then raise exception 'EVAL_INVALID_RECORD' using errcode='22023'; end if;
  if exists(select 1 from f2_eval_private.list(old,k) o where not exists(select 1 from f2_eval_private.list(p_new,k) n where n=o)) then
   raise exception 'EVAL_RECORD_IMMUTABLE' using errcode='23514';
  end if;
 end loop;

 -- RF-30: una pesada de una lista o carga ya cerrada no se anula sin Supervisor Logistico.
 if not p_supervisor and exists(select 1 from f2_eval_private.list(p_new,'annulments') a
   where not exists(select 1 from f2_eval_private.list(old,'annulments') o where o=a)
     and exists(select 1 from (select * from f2_eval_private.list(old,'lists') union all select * from f2_eval_private.list(old,'loadClosures')) l(v)
                where l.v->'captureIds' ? (a->>'captureId'))) then
  raise exception 'EVAL_LIST_LOCKED' using errcode='23514';
 end if;
 -- Listas y cargas nuevas: pesadas existentes, no anuladas y en una sola lista o carga de su tipo.
 foreach k in array array['lists','loadClosures'] loop
  if exists(select 1 from f2_eval_private.list(p_new,k) l where jsonb_typeof(l->'captureIds') is distinct from 'array' or jsonb_array_length(l->'captureIds')=0)
    then raise exception 'EVAL_INVALID_RECORD' using errcode='22023'; end if;
  if (select count(*)<>count(distinct i) from f2_eval_private.list(p_new,k) l, jsonb_array_elements_text(l->'captureIds') i)
     or exists(select 1 from f2_eval_private.list(p_new,k) l, jsonb_array_elements_text(l->'captureIds') i
       where not exists(select 1 from f2_eval_private.list(old,k) o where o=l)
         and (not exists(select 1 from f2_eval_private.list(p_new,'captures') c where c->>'id'=i) or f2_eval_private.annulled(p_new,i))) then
   raise exception 'EVAL_INVALID_RECORD' using errcode='22023';
  end if;
 end loop;
 -- Un camion con la carga cerrada no admite pesadas fuera de su hoja.
 if exists(select 1 from f2_eval_private.list(p_new,'captures') c
   join f2_eval_private.list(p_new,'plans') p on p->>'id'=c->>'assignmentId'
   join f2_eval_private.list(p_new,'loadClosures') l on l->>'trailer'=p->>'trailer'
   where not (l->'captureIds' ? (c->>'id')) and not f2_eval_private.annulled(p_new,c->>'id')) then
  raise exception 'EVAL_LOAD_CLOSED' using errcode='23514';
 end if;
 if (select count(*)<>count(distinct l->>'trailer') from f2_eval_private.list(p_new,'loadClosures') l) then raise exception 'EVAL_INVALID_RECORD' using errcode='22023'; end if;

 -- Recepcion: no hay peso sin cantidad (jabas, aves y neto positivos).
 for x in select n from f2_eval_private.list(p_new,'receptions') n where not exists(select 1 from f2_eval_private.list(old,'receptions') o where o=n) loop
  if jsonb_typeof(x->'crates') is distinct from 'number' or jsonb_typeof(x->'birds') is distinct from 'number'
     or jsonb_typeof(x->'gross') is distinct from 'number' or jsonb_typeof(x->'tarePerCrate') is distinct from 'number' or jsonb_typeof(x->'net') is distinct from 'number'
     or (x->>'crates')::numeric<1 or (x->>'birds')::numeric<1 or (x->>'net')::numeric<=0
     or abs((x->>'gross')::numeric-(x->>'crates')::numeric*(x->>'tarePerCrate')::numeric-(x->>'net')::numeric)>0.01
     or coalesce(x->>'destination','') not in ('temporal','fijo') then raise exception 'EVAL_INVALID_RECORD' using errcode='22023'; end if;
  if exists(select 1 from f2_eval_private.list(old,'receptionClosures') r where r->>'routeId'=x->>'routeId') then raise exception 'EVAL_RECEPTION_CLOSED' using errcode='23514'; end if;
 end loop;
 if exists(select 1 from f2_eval_private.list(p_new,'receptionAnnulments') a
   where not exists(select 1 from f2_eval_private.list(old,'receptionAnnulments') o where o=a)
     and (coalesce(btrim(a->>'reason'),'')='' or not exists(select 1 from f2_eval_private.list(p_new,'receptions') r where r->>'id'=a->>'captureId'))) then
  raise exception 'EVAL_INVALID_RECORD' using errcode='22023';
 end if;
 if exists(select 1 from f2_eval_private.list(p_new,'receptionAnnulments') a
   join f2_eval_private.list(p_new,'receptions') r on r->>'id'=a->>'captureId'
   join f2_eval_private.list(old,'receptionClosures') c on c->>'routeId'=r->>'routeId'
   where not exists(select 1 from f2_eval_private.list(old,'receptionAnnulments') o where o=a)) then
  raise exception 'EVAL_RECEPTION_CLOSED' using errcode='23514';
 end if;

 -- Devoluciones: solo de pesadas de una carga cerrada y sin exceder sus jabas.
 if exists(select 1 from f2_eval_private.list(p_new,'returns') r where jsonb_typeof(r->'crates') is distinct from 'number' or (r->>'crates')::numeric<1
     or coalesce(btrim(r->>'reason'),'')=''
     or not exists(select 1 from f2_eval_private.list(p_new,'loadClosures') l where l->'captureIds' ? (r->>'captureId'))) then
  raise exception 'EVAL_INVALID_RECORD' using errcode='22023';
 end if;
 if exists(select 1 from (select r->>'captureId' id,sum((r->>'crates')::numeric) n from f2_eval_private.list(p_new,'returns') r group by 1) t
   join f2_eval_private.list(p_new,'captures') c on c->>'id'=t.id where t.n>(c->>'crates')::numeric) then
  raise exception 'EVAL_RETURN_LIMIT' using errcode='22023';
 end if;
 if (select count(*)<>count(distinct a->>'returnId') from f2_eval_private.list(p_new,'returnArrivals') a)
    or exists(select 1 from f2_eval_private.list(p_new,'returnArrivals') a where not exists(select 1 from f2_eval_private.list(p_new,'returns') r where r->>'id'=a->>'returnId')) then
  raise exception 'EVAL_INVALID_RECORD' using errcode='22023';
 end if;
 -- RF-29/RF-30: con descendientes (devoluciones) no se anula la pesada raiz, ni siquiera el supervisor.
 if exists(select 1 from f2_eval_private.list(p_new,'annulments') a
   join f2_eval_private.list(p_new,'returns') r on r->>'captureId'=a->>'captureId'
   where not exists(select 1 from f2_eval_private.list(old,'annulments') o where o=a)) then
  raise exception 'EVAL_RETURN_DEPENDENT' using errcode='23514';
 end if;
 -- Nada se contabiliza dos veces: identificadores unicos por coleccion.
 if (select count(*)<>count(distinct e->>'id') from f2_eval_private.list(p_new,'receptions') e)
    or (select count(*)<>count(distinct e->>'id') from f2_eval_private.list(p_new,'returns') e)
    or (select count(*)<>count(distinct e->>'id') from f2_eval_private.list(p_new,'stockCounts') e)
    or (select count(*)<>count(distinct e->>'captureId') from f2_eval_private.list(p_new,'receptionAnnulments') e)
    or (select count(*)<>count(distinct e->>'routeId') from f2_eval_private.list(p_new,'receptionClosures') e) then
  raise exception 'EVAL_DUPLICATE_RECORD' using errcode='23505';
 end if;
 -- Devolucion pesada: aves y neto coherentes.
 for x in select n from f2_eval_private.list(p_new,'returns') n where not exists(select 1 from f2_eval_private.list(old,'returns') o where o=n) loop
  if jsonb_typeof(x->'birds') is distinct from 'number' or jsonb_typeof(x->'gross') is distinct from 'number'
     or jsonb_typeof(x->'tarePerCrate') is distinct from 'number' or jsonb_typeof(x->'net') is distinct from 'number'
     or (x->>'birds')::numeric<1 or (x->>'net')::numeric<=0
     or abs((x->>'gross')::numeric-(x->>'crates')::numeric*(x->>'tarePerCrate')::numeric-(x->>'net')::numeric)>0.01 then
   raise exception 'EVAL_INVALID_RECORD' using errcode='22023';
  end if;
 end loop;
 for x in select n from f2_eval_private.list(p_new,'stockCounts') n where not exists(select 1 from f2_eval_private.list(old,'stockCounts') o where o=n) loop
  if jsonb_typeof(x->'kg') is distinct from 'number' or jsonb_typeof(x->'birds') is distinct from 'number' or jsonb_typeof(x->'crates') is distinct from 'number'
     or (x->>'kg')::numeric<0 or (x->>'birds')::numeric<0 or (x->>'crates')::numeric<0 or coalesce(x->>'destination','') not in ('temporal','fijo') then
   raise exception 'EVAL_INVALID_RECORD' using errcode='22023';
  end if;
 end loop;
 -- El peso recibido de un cierre es la suma de recepciones vigentes y despacho directo de la ruta.
 for x in select n from f2_eval_private.list(p_new,'receptionClosures') n where not exists(select 1 from f2_eval_private.list(old,'receptionClosures') o where o=n) loop
  if jsonb_typeof(x->'guideKg') is distinct from 'number' or jsonb_typeof(x->'receivedKg') is distinct from 'number' or (x->>'guideKg')::numeric<=0
     or abs((x->>'receivedKg')::numeric
       -coalesce((select sum((r->>'net')::numeric) from f2_eval_private.list(p_new,'receptions') r where r->>'routeId'=x->>'routeId'
          and not exists(select 1 from f2_eval_private.list(p_new,'receptionAnnulments') a where a->>'captureId'=r->>'id')),0)
       -coalesce((select sum((c->>'net')::numeric) from f2_eval_private.list(p_new,'captures') c join f2_eval_private.list(p_new,'origins') o on o->>'id'=c->>'originId'
          where o->>'routeId'=x->>'routeId' and not f2_eval_private.annulled(p_new,c->>'id')),0))>0.01 then
   raise exception 'EVAL_CLOSURE_MISMATCH' using errcode='22023';
  end if;
 end loop;
end $$;

create or replace function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_annulments(previous,new.payload);
 perform f2_eval_private.validate_records_rf30(previous,new.payload,f2_eval_private.supervisor_allowed(new.actor,new.day));
 perform f2_eval_private.validate_origins(previous,new.payload);
 perform f2_eval_private.require_bambues_origins(previous,new.payload);
 return new;
end $$;
revoke all on function f2_eval_private.supervisor_allowed(uuid,date),f2_eval_private.validate_records_rf30(jsonb,jsonb,boolean) from public,anon,authenticated;

-- Jornadas vigentes del propio usuario: base para seleccionar jornada sin una fecha fija en la aplicacion.
-- No crea ni amplia accesos; cada jornada devuelta pasa la misma verificacion que la lectura de sesion.
create function public.f2_eval_days() returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; d date; days jsonb:='[]'::jsonb;
begin
 begin a:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid; exception when others then raise exception 'EVAL_DENIED' using errcode='42501'; end;
 for d in select s.day from f2_eval_private.actor_scope s where s.actor=a and s.revoked_at is null and s.expires_at>clock_timestamp() order by s.day loop
  perform f2_eval_private.require_scope(d);
  days:=days||to_jsonb(d);
 end loop;
 return days;
end $$;
revoke all on function public.f2_eval_days() from public,anon;
grant execute on function public.f2_eval_days() to authenticated;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

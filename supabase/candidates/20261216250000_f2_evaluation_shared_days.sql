-- Evaluacion: jornada compartida entre operadores autorizados y niveles operativos revocables.
-- Requiere 20261216230000. Instala sin miembros: cada sesion sigue siendo individual hasta asignarlos.
-- No amplia accesos comerciales (cada miembro necesita su habilitacion de jornada y sus permisos de pedidos),
-- no crea movimientos ni escribe en T1 o SharePoint. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create table f2_eval_private.day_members(
 day date not null, actor uuid not null, owner uuid not null,
 level text not null check(level in ('operador','supervisor','superior')),
 expires_at timestamptz not null, revoked_at timestamptz,
 primary key(day,actor)
);
alter table f2_eval_private.day_members enable row level security;
revoke all on f2_eval_private.day_members from public,anon,authenticated;

-- Quien guarda cada revision, aunque la sesion sea compartida.
alter table f2_eval_private.session_history add column saved_by uuid
 default (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;

-- Misma verificacion que antes; devuelve el titular de la jornada compartida. La revision de la sesion y el
-- bloqueo por titular evitan que dos operadores se pisen o dupliquen asignaciones y pesadas.
create or replace function f2_eval_private.require_scope(p_day date) returns uuid
language plpgsql security definer set search_path='' as $$
declare a uuid; sid uuid; token_exp double precision; claims jsonb; scope_row f2_eval_private.actor_scope%rowtype; shared uuid;
begin
 begin claims:=current_setting('request.jwt.claims',true)::jsonb;a:=(claims->>'sub')::uuid;sid:=(claims->>'session_id')::uuid;token_exp:=(claims->>'exp')::double precision; exception when others then raise exception 'EVAL_DENIED' using errcode='42501'; end;
 if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated'
    or claims->>'role' is distinct from 'authenticated' or claims->>'aud' is distinct from 'authenticated'
    or claims->'is_anonymous' is distinct from 'false'::jsonb
    or claims->>'sub' is distinct from a::text
    or a is null or sid is null or token_exp is null or token_exp<=extract(epoch from clock_timestamp()) or p_day is null then
  raise exception 'EVAL_DENIED' using errcode='42501';
 end if;
 if persist07_sales_api.can_read_orders() is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 select * into scope_row from f2_eval_private.actor_scope where actor=a and day=p_day for share;
 if not found or scope_row.revoked_at is not null or scope_row.expires_at<=clock_timestamp() then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 select m.owner into shared from f2_eval_private.day_members m where m.actor=a and m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp();
 return coalesce(shared,a);
end $$;

-- El permiso de supervisor es de la persona que guarda, no del titular de la sesion.
create or replace function f2_eval_private.supervisor_allowed(p_actor uuid,p_day date) returns boolean
language sql stable set search_path='' as $$
 with me as (select coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid,p_actor) id)
 select exists(select 1 from me,f2_eval_private.supervisor_scope s where s.actor=me.id and s.day=p_day and s.revoked_at is null and s.expires_at>clock_timestamp())
     or exists(select 1 from me,f2_eval_private.day_members m where m.actor=me.id and m.day=p_day and m.level in ('supervisor','superior') and m.revoked_at is null and m.expires_at>clock_timestamp())
$$;

-- Las referencias comerciales son las que verifico quien guarda.
create or replace function f2_eval_private.order_limits_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; k record; lim f2_eval_private.order_limits%rowtype; used record;
 me uuid:=coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid,new.actor);
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 old_payload:=coalesce(old_payload,'{}'::jsonb);
 for k in
  select distinct p->>'orderId' o, p->>'lineId' l from jsonb_array_elements(new.payload->'plans') p
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p)
 loop
  select * into lim from f2_eval_private.order_limits t where t.actor=me and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
  if not found then raise exception 'EVAL_ORDER_UNVERIFIED' using errcode='23514'; end if;
  select sum((p->>'crates')::numeric) crates, sum(coalesce((p->>'male')::numeric,0)) male, sum(coalesce((p->>'female')::numeric,0)) female
    into used from jsonb_array_elements(new.payload->'plans') p where p->>'orderId'=k.o and p->>'lineId'=k.l;
  if used.crates>lim.crate_limit or (lim.male+lim.female>0 and (used.male>lim.male or used.female>lim.female)) then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
 end loop;
 for k in
  select distinct c->>'orderId' o, c->>'lineId' l from jsonb_array_elements(coalesce(new.payload->'gridDistribution'->'cells','[]'::jsonb)) c
   where (select jsonb_agg(a order by a::text) from jsonb_array_elements(new.payload->'gridDistribution'->'cells') a where a->>'orderId'=c->>'orderId' and a->>'lineId'=c->>'lineId')
     is distinct from (select jsonb_agg(b order by b::text) from jsonb_array_elements(coalesce(old_payload->'gridDistribution'->'cells','[]'::jsonb)) b where b->>'orderId'=c->>'orderId' and b->>'lineId'=c->>'lineId')
 loop
  select * into lim from f2_eval_private.order_limits t where t.actor=me and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
  if not found then raise exception 'EVAL_ORDER_UNVERIFIED' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(new.payload->'gridDistribution'->'cells') c where c->>'orderId'=k.o and c->>'lineId'=k.l
      group by c->>'part' having min((c->>'amount')::numeric)<0
       or sum((c->>'amount')::numeric)>case c->>'part' when 'male' then lim.male when 'female' then lim.female when 'quantity' then lim.quantity else 0 end) then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
 end loop;
 return new;
end$$;

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

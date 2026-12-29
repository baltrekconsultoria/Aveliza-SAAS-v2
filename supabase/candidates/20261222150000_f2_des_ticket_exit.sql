-- DES-02A.3 WIP: transactional ticket emission and separately authorized departure.
-- Requires PES, site, MAE, DES-02A.1, DES-02A.2 and ticket identity candidate.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.des_allocate_ticket(uuid,text,text,uuid)') is null or to_regprocedure('public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb)') is null then raise exception 'DES_ACTION_PREREQUISITE';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.des_exit_scope(actor uuid not null,day date not null,expires_at timestamptz not null,revoked_at timestamptz,primary key(actor,day));
create table f2_eval_private.des_ticket_captures(owner uuid not null,day date not null,capture_id text not null,ticket_id uuid not null references f2_eval_private.des_tickets(id),primary key(owner,day,capture_id));
create table f2_eval_private.des_action_requests(owner uuid not null,request_id uuid not null,day date not null,expected bigint not null,actor uuid not null,kind text not null,subject text not null,module text,result jsonb not null,primary key(owner,request_id));
create table f2_eval_private.des_action_intents(tx bigint not null,owner uuid not null,day date not null,kind text not null,event jsonb not null,primary key(tx,owner,day));
alter table f2_eval_private.des_exit_scope enable row level security;
alter table f2_eval_private.des_ticket_captures enable row level security;
alter table f2_eval_private.des_action_requests enable row level security;
alter table f2_eval_private.des_action_intents enable row level security;
revoke all on f2_eval_private.des_exit_scope,f2_eval_private.des_ticket_captures,f2_eval_private.des_action_requests,f2_eval_private.des_action_intents from public,anon,authenticated,service_role;
create function f2_eval_private.des_action_guard() returns trigger language plpgsql set search_path='' as $$
declare prior jsonb; k text; e jsonb; authorized jsonb;kind text;n int:=0;
begin
 select payload into prior from f2_eval_private.session_current where actor=new.actor and day=new.day;
 foreach k in array array['issuedTickets','exitAuthorizations'] loop
  if jsonb_typeof(coalesce(new.payload->k,'[]'::jsonb)) is distinct from 'array' then raise exception 'DES_ACTION_INVALID' using errcode='22023';end if;
  if k='issuedTickets' and ((select count(*)<>count(distinct v->>'ticketId') or count(*)<>count(distinct v->>'listCode') from jsonb_array_elements(coalesce(new.payload->k,'[]'::jsonb)) v)) then raise exception 'DES_ACTION_DUPLICATE' using errcode='23514';end if;
  if k='exitAuthorizations' and ((select count(*)<>count(distinct v->>'trailer') from jsonb_array_elements(coalesce(new.payload->k,'[]'::jsonb)) v)) then raise exception 'DES_ACTION_DUPLICATE' using errcode='23514';end if;
  if exists(select 1 from jsonb_array_elements(coalesce(prior->k,'[]'::jsonb)) previous_entry where not exists(select 1 from jsonb_array_elements(coalesce(new.payload->k,'[]'::jsonb)) cur where cur=previous_entry)) then raise exception 'DES_ACTION_IMMUTABLE' using errcode='23514';end if;
  for e in select cur from jsonb_array_elements(coalesce(new.payload->k,'[]'::jsonb)) cur where not exists(select 1 from jsonb_array_elements(coalesce(prior->k,'[]'::jsonb)) previous_entry where previous_entry=cur) loop
   n:=n+1;select i.event,i.kind into authorized,kind from f2_eval_private.des_action_intents i where i.tx=txid_current() and i.owner=new.actor and i.day=new.day;
   if n<>1 or authorized is distinct from e or kind is distinct from k then raise exception 'DES_ACTION_RPC_REQUIRED' using errcode='23514';end if;
  end loop;
 end loop;return new;
end$$;
revoke all on function f2_eval_private.des_action_guard() from public,anon,authenticated,service_role;
create trigger f2_eval_u_des_actions before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.des_action_guard();
reset role;

create function public.f2_eval_emit_ticket(p_day date,p_expected bigint,p_request uuid,p_list text,p_module text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare owner_id uuid;me uuid;site uuid;k uuid;payload jsonb;rev bigint;prior f2_eval_private.des_action_requests%rowtype;
 list jsonb;cap jsonb;cid text;truck text;ticket jsonb;event jsonb;reply jsonb;site_code text;configured_site_code text;first_rev bigint;before_capture jsonb;
begin
 if p_request is null or p_expected is null or p_expected<0 or coalesce(btrim(p_list),'')='' or coalesce(btrim(p_module),'')='' then raise exception 'DES_ACTION_INVALID' using errcode='22023';end if;
 owner_id:=f2_eval_private.require_scope(p_day);me:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));perform f2_eval_private.require_scope(p_day);
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=owner_id and s.day=p_day for update;
 if not found then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_ACTION_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,owner_id]) x order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);if site is null or f2_eval_private.capture_site_current(owner_id) is distinct from site then raise exception 'DES_ACTION_DENIED' using errcode='42501';end if;
 select * into prior from f2_eval_private.des_action_requests where owner=owner_id and request_id=p_request;
 if found then
  if prior.day<>p_day or prior.expected<>p_expected or prior.actor<>me or prior.kind<>'ticket' or prior.subject<>p_list or prior.module is distinct from p_module then raise exception 'DES_ACTION_REQUEST_CONFLICT' using errcode='23505';end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 if rev<>p_expected then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001';end if;
 if (select count(*) from jsonb_array_elements(coalesce(payload->'lists','[]'::jsonb)) l where l->>'code'=p_list)<>1 then raise exception 'DES_TICKET_LIST_UNKNOWN' using errcode='23514';end if;
 select l into list from jsonb_array_elements(coalesce(payload->'lists','[]'::jsonb)) l where l->>'code'=p_list;
 if list is null or jsonb_typeof(list->'captureIds') is distinct from 'array' or jsonb_array_length(list->'captureIds')=0 then raise exception 'DES_TICKET_LIST_UNKNOWN' using errcode='23514';end if;
 if exists(select 1 from jsonb_array_elements(coalesce(payload->'issuedTickets','[]'::jsonb)) x where x->>'listCode'=p_list) then raise exception 'DES_TICKET_ALREADY_ISSUED' using errcode='23514';end if;
 for cid in select jsonb_array_elements_text(list->'captureIds') loop
  select c into cap from jsonb_array_elements(payload->'captures') c where c->>'id'=cid;
  if cap is null or f2_eval_private.annulled(payload,cid) or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=cap->>'trailer') then raise exception 'DES_TICKET_CAPTURE_INVALID' using errcode='23514';end if;
  select min(h.revision) into first_rev from f2_eval_private.session_history h where h.actor=owner_id and h.day=p_day and exists(select 1 from jsonb_array_elements(coalesce(h.payload->'captures','[]'::jsonb)) c where c=cap);
  select h.payload into before_capture from f2_eval_private.session_history h where h.actor=owner_id and h.day=p_day and h.revision=first_rev-1;
  if before_capture is null or not exists(select 1 from f2_eval_private.confirmed_trucks(before_capture) t where t=cap->>'trailer') or not exists(select 1 from jsonb_array_elements(coalesce(before_capture->'plans','[]'::jsonb)) p where p->>'id'=cap->>'assignmentId' and p->>'trailer'=cap->>'trailer' and p->>'orderId'=cap->>'orderId' and p->>'lineId'=cap->>'lineId') then raise exception 'DES_TICKET_CAPTURE_UNRECOGNIZED' using errcode='23514';end if;
  if truck is null then truck:=cap->>'trailer';elsif truck is distinct from cap->>'trailer' then raise exception 'DES_TICKET_MIXED_LOADS' using errcode='23514';end if;
 end loop;
 select s.code into site_code from public.sites s where s.id=site and s.is_active for share;
 ticket:=f2_eval_private.des_allocate_ticket(site,p_module,owner_id::text||'|'||p_day::text||'|'||p_list,p_request);
 select t.site_code into configured_site_code from f2_eval_private.des_tickets t where t.id=(ticket->>'ticketId')::uuid;
 if site_code is null or configured_site_code is distinct from site_code then raise exception 'DES_TICKET_SITE_CODE_MISMATCH' using errcode='23514';end if;
 event:=jsonb_build_object('ticketId',ticket->>'ticketId','identifier',ticket->>'identifier','correlative',ticket->>'number','listCode',p_list,'captureIds',list->'captureIds','trailer',truck,'moduleCode',p_module,'siteId',site,'siteCode',site_code,'actorId',me,'at',clock_timestamp());
 for cid in select jsonb_array_elements_text(list->'captureIds') loop insert into f2_eval_private.des_ticket_captures values(owner_id,p_day,cid,(ticket->>'ticketId')::uuid);end loop;
 insert into f2_eval_private.des_action_intents values(txid_current(),owner_id,p_day,'issuedTickets',event);
 payload:=jsonb_set(payload,'{issuedTickets}',coalesce(payload->'issuedTickets','[]'::jsonb)||jsonb_build_array(event),true);
 reply:=public.f2_eval_session_save(p_day,p_expected,p_request,payload);
 delete from f2_eval_private.des_action_intents where tx=txid_current() and owner=owner_id and day=p_day;
 reply:=reply||jsonb_build_object('ticket',event,'replayed',false);
 insert into f2_eval_private.des_action_requests values(owner_id,p_request,p_day,p_expected,me,'ticket',p_list,p_module,reply);
 return reply;
end$$;
revoke all on function public.f2_eval_emit_ticket(date,bigint,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_emit_ticket(date,bigint,uuid,text,text) to authenticated;

create function public.f2_eval_authorize_departure(p_day date,p_expected bigint,p_request uuid,p_truck text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare owner_id uuid;me uuid;site uuid;k uuid;payload jsonb;rev bigint;prior f2_eval_private.des_action_requests%rowtype;
 closure jsonb;event jsonb;reply jsonb;
begin
 if p_request is null or p_expected is null or p_expected<0 or coalesce(btrim(p_truck),'')='' then raise exception 'DES_ACTION_INVALID' using errcode='22023';end if;
 owner_id:=f2_eval_private.require_scope(p_day);me:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));perform f2_eval_private.require_scope(p_day);
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=owner_id and s.day=p_day for update;
 if not found then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.des_exit_scope where actor=me and day=p_day and revoked_at is null and expires_at>clock_timestamp() for share;
 if not found or not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_EXIT_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,owner_id]) x order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);if site is null or f2_eval_private.capture_site_current(owner_id) is distinct from site then raise exception 'DES_EXIT_DENIED' using errcode='42501';end if;
 select * into prior from f2_eval_private.des_action_requests where owner=owner_id and request_id=p_request;
 if found then
  if prior.day<>p_day or prior.expected<>p_expected or prior.actor<>me or prior.kind<>'exit' or prior.subject<>p_truck then raise exception 'DES_ACTION_REQUEST_CONFLICT' using errcode='23505';end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 if rev<>p_expected then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001';end if;
 select l into closure from jsonb_array_elements(coalesce(payload->'loadClosures','[]'::jsonb)) l where l->>'trailer'=p_truck;
 if closure is null or closure->'association'->>'driverId' is null or closure->'association'->>'siteId' is distinct from site::text then raise exception 'DES_EXIT_CLOSURE_REQUIRED' using errcode='23514';end if;
 if exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) x where x->>'trailer'=p_truck) then raise exception 'DES_EXIT_ALREADY_AUTHORIZED' using errcode='23514';end if;
 event:=jsonb_build_object('closureCode',closure->>'code','trailer',p_truck,'siteId',site,'actorId',me,'at',clock_timestamp());
 insert into f2_eval_private.des_action_intents values(txid_current(),owner_id,p_day,'exitAuthorizations',event);
 payload:=jsonb_set(payload,'{exitAuthorizations}',coalesce(payload->'exitAuthorizations','[]'::jsonb)||jsonb_build_array(event),true);
 reply:=public.f2_eval_session_save(p_day,p_expected,p_request,payload);
 delete from f2_eval_private.des_action_intents where tx=txid_current() and owner=owner_id and day=p_day;
 reply:=reply||jsonb_build_object('authorization',event,'replayed',false);
 insert into f2_eval_private.des_action_requests values(owner_id,p_request,p_day,p_expected,me,'exit',p_truck,null,reply);
 return reply;
end$$;
revoke all on function public.f2_eval_authorize_departure(date,bigint,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_authorize_departure(date,bigint,uuid,text) to authenticated;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

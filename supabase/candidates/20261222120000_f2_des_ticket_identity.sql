-- AVZ-DES-02A, local WIP: internal ticket numbering primitive only.
-- No public API or grants; module configuration and authorization are not implemented.
-- Must be invoked inside the future authenticated closure transaction after all checks.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.confirmed_capture_guard()') is null
 or to_regprocedure('f2_eval_private.capture_site_current(uuid)') is null
 or to_regclass('public.f2_vehicles') is null
 or to_regclass('public.f2_drivers') is null then raise exception 'DES_PREREQUISITE'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.des_ticket_modules(
 site_id uuid not null, site_code text not null check(length(btrim(site_code)) between 1 and 30),
 module_code text not null check(length(btrim(module_code)) between 1 and 30),
 active boolean not null default false, primary key(site_id,module_code), unique(site_code,module_code));
create table f2_eval_private.des_ticket_counters(
 site_id uuid not null, module_code text not null, last_number bigint not null check(last_number>0),
 primary key(site_id,module_code), foreign key(site_id,module_code) references f2_eval_private.des_ticket_modules(site_id,module_code));
create table f2_eval_private.des_tickets(
 id uuid primary key default gen_random_uuid(),site_id uuid not null, site_code text not null,module_code text not null,
 source_key text not null, number bigint not null check(number>0), identifier text not null unique,
 unique(site_id,module_code,number),unique(site_id,source_key),
 foreign key(site_id,module_code) references f2_eval_private.des_ticket_modules(site_id,module_code));
create table f2_eval_private.des_ticket_requests(
 request_id uuid primary key,site_id uuid not null,module_code text not null,source_key text not null,
 ticket_id uuid not null references f2_eval_private.des_tickets(id));
alter table f2_eval_private.des_ticket_modules enable row level security;
alter table f2_eval_private.des_ticket_counters enable row level security;
alter table f2_eval_private.des_tickets enable row level security;
alter table f2_eval_private.des_ticket_requests enable row level security;
revoke all on f2_eval_private.des_ticket_modules,f2_eval_private.des_ticket_counters,f2_eval_private.des_tickets,f2_eval_private.des_ticket_requests from public,anon,authenticated,service_role;
-- Private primitive: caller must validate actor, day, persisted list, module and source identity.
create function f2_eval_private.des_allocate_ticket(p_site uuid,p_module text,p_source text,p_request uuid)
returns jsonb language plpgsql set search_path='' as $$
declare m f2_eval_private.des_ticket_modules%rowtype; r f2_eval_private.des_ticket_requests%rowtype;
 t f2_eval_private.des_tickets%rowtype; n bigint;
begin
 if p_site is null or p_request is null or p_module is null or length(btrim(p_module))=0 or length(p_module)>30
 or p_source is null or length(btrim(p_source))=0 or length(p_source)>500 then raise exception 'DES_TICKET_INVALID' using errcode='22023';end if;
 -- Same request is serialized globally, then the site/module counter. No global counter.
 perform pg_advisory_xact_lock(hashtextextended('des:ticket:req:'||p_request::text,0));
 select * into r from f2_eval_private.des_ticket_requests where request_id=p_request;
 if found then
  if r.site_id<>p_site or r.module_code<>p_module or r.source_key<>p_source then raise exception 'DES_TICKET_REQUEST_CONFLICT' using errcode='23505';end if;
  select * into t from f2_eval_private.des_tickets where id=r.ticket_id;
  return jsonb_build_object('ticketId',t.id,'identifier',t.identifier,'number',t.number,'replayed',true);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('des:ticket:scope:'||p_site::text||':'||p_module,0));
 select * into m from f2_eval_private.des_ticket_modules where site_id=p_site and module_code=p_module for share;
 if not found or not m.active then raise exception 'DES_TICKET_MODULE_UNAVAILABLE' using errcode='23514';end if;
 select * into t from f2_eval_private.des_tickets where site_id=p_site and source_key=p_source;
 if found and t.module_code<>p_module then raise exception 'DES_TICKET_SOURCE_CONFLICT' using errcode='23505';end if;
 if not found then
  insert into f2_eval_private.des_ticket_counters(site_id,module_code,last_number) values(p_site,p_module,1)
   on conflict(site_id,module_code) do update set last_number=des_ticket_counters.last_number+1 returning last_number into n;
  insert into f2_eval_private.des_tickets(site_id,site_code,module_code,source_key,number,identifier)
   values(p_site,m.site_code,p_module,p_source,n,m.site_code||'-'||p_module||'-'||n::text) returning * into t;
 end if;
 insert into f2_eval_private.des_ticket_requests values(p_request,p_site,p_module,p_source,t.id);
 return jsonb_build_object('ticketId',t.id,'identifier',t.identifier,'number',t.number,'replayed',false);
end$$;
revoke all on function f2_eval_private.des_allocate_ticket(uuid,text,text,uuid) from public,anon,authenticated,service_role;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

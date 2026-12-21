-- DES-02A.1: private evaluation load closure; no ticket or departure authorization.
-- Requires PES-02, PES-02C and MAE. The shared evaluation snapshot remains the source.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.confirmed_capture_guard()') is null or to_regprocedure('f2_eval_private.capture_site_current(uuid)') is null
 or to_regclass('public.f2_vehicles') is null or to_regclass('public.f2_drivers') is null then raise exception 'DES_CLOSE_PREREQUISITE'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.des_close_requests(owner uuid not null,request_id uuid not null,day date not null,expected bigint not null,truck text not null,driver uuid not null,actor uuid not null,result jsonb not null,primary key(owner,request_id));
create table f2_eval_private.des_close_intents(tx bigint not null,owner uuid not null,day date not null,closure jsonb not null,primary key(tx,owner,day));
alter table f2_eval_private.des_close_requests enable row level security;
alter table f2_eval_private.des_close_intents enable row level security;
revoke all on f2_eval_private.des_close_requests,f2_eval_private.des_close_intents from public,anon,authenticated,service_role;
create function f2_eval_private.des_close_guard() returns trigger language plpgsql set search_path='' as $$
declare prior jsonb; c jsonb; permit jsonb; count_new integer:=0;
begin
 select payload into prior from f2_eval_private.session_current where actor=new.actor and day=new.day;
 for c in select v from jsonb_array_elements(coalesce(new.payload->'loadClosures','[]'::jsonb)) v
  where not exists(select 1 from jsonb_array_elements(coalesce(prior->'loadClosures','[]'::jsonb)) o where o=v)
 loop
  count_new:=count_new+1;
  select closure into permit from f2_eval_private.des_close_intents where tx=txid_current() and owner=new.actor and day=new.day;
  if permit is distinct from c or count_new<>1 then raise exception 'DES_CLOSE_RPC_REQUIRED' using errcode='23514';end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.des_close_guard() from public,anon,authenticated,service_role;
create trigger f2_eval_w_des_close before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.des_close_guard();
reset role;

-- SECURITY DEFINER must be installed by a role authorized to read MAE; only authenticated gets EXECUTE.
create function public.f2_eval_t2_drivers(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare owner_id uuid; me uuid; site uuid;
begin
 owner_id:=f2_eval_private.require_scope(p_day);me:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_CLOSE_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||x::text,0)) from (select distinct u x from unnest(array[me,owner_id]) u order by u) q;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(owner_id) is distinct from site then raise exception 'DES_CLOSE_DENIED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.full_name) order by d.full_name,d.id)
  from public.f2_drivers d join public.f2_driver_sites a on a.driver_id=d.id and a.site_id=site
  where d.status='active' and a.available),'[]'::jsonb);
end$$;
revoke all on function public.f2_eval_t2_drivers(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_t2_drivers(date) to authenticated;

create function public.f2_eval_close_load(p_day date,p_expected bigint,p_request uuid,p_truck text,p_driver uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare owner_id uuid;me uuid;site uuid;v uuid;vehicle text;plate text;driver_name text;site_code text;
 payload jsonb; rev bigint; prior f2_eval_private.des_close_requests%rowtype; closure jsonb; captures jsonb; reply jsonb; plan jsonb; loaded numeric; k uuid;
begin
 if p_request is null or p_expected is null or p_expected<0 or p_driver is null or coalesce(btrim(p_truck),'')='' then raise exception 'DES_CLOSE_INVALID' using errcode='22023';end if;
 owner_id:=f2_eval_private.require_scope(p_day);me:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
 perform f2_eval_private.require_scope(p_day);
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=owner_id and s.day=p_day for update;
 if not found then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_CLOSE_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,owner_id]) x order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(owner_id) is distinct from site then raise exception 'DES_CLOSE_DENIED' using errcode='42501';end if;
 select * into prior from f2_eval_private.des_close_requests where owner=owner_id and request_id=p_request;
 if found then
  if prior.day<>p_day or prior.expected<>p_expected or prior.truck<>p_truck or prior.driver<>p_driver or prior.actor<>me then raise exception 'DES_CLOSE_REQUEST_CONFLICT' using errcode='23505';end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 if rev<>p_expected then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001';end if;
 if not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=p_truck) then raise exception 'DES_CLOSE_NOT_CONFIRMED' using errcode='23514';end if;
 if exists(select 1 from jsonb_array_elements(coalesce(payload->'loadClosures','[]'::jsonb)) l where l->>'trailer'=p_truck) then raise exception 'DES_ALREADY_CLOSED' using errcode='23514';end if;
 vehicle:=payload->'trailerVehicles'->>p_truck;
 if vehicle is null or vehicle !~* '^t2:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'DES_VEHICLE_REQUIRED' using errcode='23514';end if;
 v:=substring(vehicle from 4)::uuid;
 -- Same row lock order as MAE availability: site, vehicle, driver, vehicle/site, driver/site.
 select s.code into site_code from public.sites s where s.id=site and s.is_active for share;
 select x.plate into plate from public.f2_vehicles x where x.id=v and x.status='active' for share;
 select d.full_name into driver_name from public.f2_drivers d where d.id=p_driver and d.status='active' for share;
 perform 1 from public.f2_vehicle_sites x where x.vehicle_id=v and x.site_id=site and x.available for share;
 if not found then raise exception 'DES_VEHICLE_UNAVAILABLE' using errcode='23514';end if;
 perform 1 from public.f2_driver_sites x where x.driver_id=p_driver and x.site_id=site and x.available for share;
 if not found or driver_name is null then raise exception 'DES_DRIVER_UNAVAILABLE' using errcode='23514';end if;
 if site_code is null or plate is null then raise exception 'DES_VEHICLE_UNAVAILABLE' using errcode='23514';end if;
 select coalesce(jsonb_agg(c->>'id' order by c->>'id'),'[]'::jsonb) into captures from jsonb_array_elements(payload->'captures') c
  where c->>'trailer'=p_truck and not f2_eval_private.annulled(payload,c->>'id');
 if jsonb_array_length(captures)=0 then raise exception 'DES_CAPTURE_REQUIRED' using errcode='23514';end if;
 -- DES-02A.1 keeps the old limits. Difference handling is added separately.
 for plan in select p from jsonb_array_elements(payload->'plans') p where p->>'trailer'=p_truck loop
  select coalesce(sum((c->>'crates')::numeric),0) into loaded from jsonb_array_elements(payload->'captures') c where c->>'assignmentId'=plan->>'id' and not f2_eval_private.annulled(payload,c->>'id');
  if loaded<>(plan->>'crates')::numeric then raise exception 'DES_DIFFERENCE_REQUIRES_RECONCILIATION' using errcode='23514';end if;
 end loop;
 closure:=jsonb_build_object('code','EVAL-'||p_request::text,'trailer',p_truck,'captureIds',captures,'at',clock_timestamp(),
  'association',jsonb_build_object('version',1,'driverId',p_driver,'driverName',driver_name,'vehicleId',vehicle,'plate',plate,'siteId',site,'siteCode',site_code,'actorId',me,'associatedAt',clock_timestamp()));
 insert into f2_eval_private.des_close_intents values(txid_current(),owner_id,p_day,closure);
 payload:=jsonb_set(payload,'{loadClosures}',coalesce(payload->'loadClosures','[]'::jsonb)||jsonb_build_array(closure),true);
 reply:=public.f2_eval_session_save(p_day,p_expected,p_request,payload);
 delete from f2_eval_private.des_close_intents where tx=txid_current() and owner=owner_id and day=p_day;
 reply:=reply||jsonb_build_object('closure',closure,'replayed',false);
 insert into f2_eval_private.des_close_requests values(owner_id,p_request,p_day,p_expected,p_truck,p_driver,me,reply);
 return reply;
end$$;
revoke all on function public.f2_eval_close_load(date,bigint,uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_close_load(date,bigint,uuid,text,uuid) to authenticated;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

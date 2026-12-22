-- DES-02A.2: server-enforced, per-capture justified excess; preserves assignment limits.
-- New captures with units must identify whether they were registered, calculated or unknown.
begin;
do $$begin
 if to_regprocedure('public.f2_eval_close_load(date,bigint,uuid,text,uuid)') is null then raise exception 'DES_DIFF_PREREQUISITE';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
-- The default bridge is deliberately closed until an accredited availability source is installed.
create function f2_eval_private.des_reserve_available_excess(p_owner uuid,p_day date,p_capture jsonb,p_quantity numeric,p_payload jsonb) returns boolean
language sql volatile set search_path='' as $$ select false $$;
create function f2_eval_private.des_capture_excess_valid(p jsonb,p_old jsonb,p_field text,p_value text,p_limit numeric,p_owner uuid,p_day date) returns boolean
language plpgsql volatile set search_path='' as $$
declare c jsonb; running numeric:=0; before_excess numeric; extra numeric;
begin
 if p_field not in ('assignmentId','originId') or p_value is null or p_limit is null then return false;end if;
 select coalesce(sum((x->>'crates')::numeric),0) into running from jsonb_array_elements(coalesce(p_old->'captures','[]'::jsonb)) x where x->>p_field=p_value and not f2_eval_private.annulled(p,x->>'id');
 for c in select x from jsonb_array_elements(coalesce(p->'captures','[]'::jsonb)) with ordinality e(x,ord)
   where x->>p_field=p_value and not f2_eval_private.annulled(p,x->>'id') and not exists(select 1 from jsonb_array_elements(coalesce(p_old->'captures','[]'::jsonb)) old where old=x) order by ord loop
  before_excess:=greatest(running-p_limit,0);running:=running+(c->>'crates')::numeric;extra:=greatest(running-p_limit,0)-before_excess;
  if extra>0 then
   if jsonb_typeof(c->'excessReason') is distinct from 'string' or length(btrim(c->>'excessReason')) not between 1 and 500 then return false;end if;
   if not f2_eval_private.des_reserve_available_excess(p_owner,p_day,c,extra,p) then raise exception 'DES_EXCESS_AVAILABILITY_UNVERIFIED' using errcode='23514';end if;
  end if;
 end loop;
 return true;
end$$;
create function f2_eval_private.des_capture_metadata_guard() returns trigger language plpgsql set search_path='' as $$
declare prior jsonb;c jsonb;
begin
 select payload into prior from f2_eval_private.session_current where actor=new.actor and day=new.day;
 for c in select x from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) x
   where not exists(select 1 from jsonb_array_elements(coalesce(prior->'captures','[]'::jsonb)) o where o=x) loop
  if c ? 'units' and (jsonb_typeof(c->'units') is distinct from 'number' or (c->>'units')::numeric<0 or trunc((c->>'units')::numeric)<>(c->>'units')::numeric or (c->>'units')::numeric>9007199254740991 or coalesce(c->>'unitsSource','') not in ('registered','calculated','unknown')) then raise exception 'DES_UNITS_SOURCE_REQUIRED' using errcode='22023';end if;
  if c ? 'unitsSource' and (not (c ? 'units') or coalesce(c->>'unitsSource','') not in ('registered','calculated','unknown')) then raise exception 'DES_UNITS_SOURCE_INVALID' using errcode='22023';end if;
  if c ? 'excessReason' and (jsonb_typeof(c->'excessReason') is distinct from 'string' or length(btrim(c->>'excessReason')) not between 1 and 500) then raise exception 'DES_EXCESS_REASON_INVALID' using errcode='22023';end if;
 end loop;return new;
end$$;
revoke all on function f2_eval_private.des_capture_excess_valid(jsonb,jsonb,text,text,numeric,uuid,date),f2_eval_private.des_reserve_available_excess(uuid,date,jsonb,numeric,jsonb),f2_eval_private.des_capture_metadata_guard() from public,anon,authenticated,service_role;
create trigger f2_eval_v_des_capture_metadata before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.des_capture_metadata_guard();
-- Exact-match patch fails closed if the certified predecessor differs.
do $patch$ declare d text;n text;begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'if total>(current_plan->>''crates'')::numeric then raise exception ''EVAL_CAPTURE_LIMIT''', 'if total>(current_plan->>''crates'')::numeric and not f2_eval_private.des_capture_excess_valid(p_payload,old_row.payload,''assignmentId'',c->>''assignmentId'',(current_plan->>''crates'')::numeric,a,p_day) then raise exception ''EVAL_CAPTURE_LIMIT''');
 if n=d then raise exception 'DES_DIFF_SAVE_PATCH_FAILED';end if;execute n;
 -- Origin allocation limits remain unchanged until independently accredited availability exists.
end $patch$;
alter table f2_eval_private.des_close_requests add column reasons jsonb not null default '{}'::jsonb;
reset role;

create function public.f2_eval_close_load(p_day date,p_expected bigint,p_request uuid,p_truck text,p_driver uuid,p_reasons jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare owner_id uuid;me uuid;site uuid;v uuid;vehicle text;plate text;driver_name text;site_code text;
 payload jsonb; rev bigint; prior f2_eval_private.des_close_requests%rowtype; closure jsonb; captures jsonb; reply jsonb; plan jsonb; loaded numeric; k uuid; lines jsonb:='[]'::jsonb; diff numeric; reason text;
begin
 if jsonb_typeof(p_reasons) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_reasons))>500 then raise exception 'DES_REASONS_INVALID' using errcode='22023';end if;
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
  if prior.day<>p_day or prior.expected<>p_expected or prior.truck<>p_truck or prior.driver<>p_driver or prior.actor<>me or prior.reasons<>p_reasons then raise exception 'DES_CLOSE_REQUEST_CONFLICT' using errcode='23505';end if;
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
  diff:=loaded-(plan->>'crates')::numeric;reason:=nullif(btrim(p_reasons->>(plan->>'id')),'');
  if p_reasons ? (plan->>'id') and jsonb_typeof(p_reasons->(plan->>'id')) is distinct from 'string' then raise exception 'DES_REASONS_INVALID' using errcode='22023';end if;
  if diff<>0 and (reason is null or length(reason)>500) then raise exception 'DES_DIFFERENCE_REASON_REQUIRED' using errcode='23514';end if;
  lines:=lines||jsonb_build_array(jsonb_build_object('assignmentId',plan->>'id','orderId',plan->>'orderId','lineId',plan->>'lineId','assigned',(plan->>'crates')::numeric,'loaded',loaded,'difference',diff,'pending',greatest(-diff,0),'reason',case when diff<>0 then reason else null end));
 end loop;
 closure:=jsonb_build_object('code','EVAL-'||p_request::text,'trailer',p_truck,'captureIds',captures,'at',clock_timestamp(),
  'lines',lines,'association',jsonb_build_object('version',1,'driverId',p_driver,'driverName',driver_name,'vehicleId',vehicle,'plate',plate,'siteId',site,'siteCode',site_code,'actorId',me,'associatedAt',clock_timestamp()));
 insert into f2_eval_private.des_close_intents values(txid_current(),owner_id,p_day,closure);
 payload:=jsonb_set(payload,'{loadClosures}',coalesce(payload->'loadClosures','[]'::jsonb)||jsonb_build_array(closure),true);
 reply:=public.f2_eval_session_save(p_day,p_expected,p_request,payload);
 delete from f2_eval_private.des_close_intents where tx=txid_current() and owner=owner_id and day=p_day;
 reply:=reply||jsonb_build_object('closure',closure,'replayed',false);
 insert into f2_eval_private.des_close_requests(owner,request_id,day,expected,truck,driver,actor,result,reasons) values(owner_id,p_request,p_day,p_expected,p_truck,p_driver,me,reply,p_reasons);
 return reply;
end$$;
revoke all on function public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb) to authenticated;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;

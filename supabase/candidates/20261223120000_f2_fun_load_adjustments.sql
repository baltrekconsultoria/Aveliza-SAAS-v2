-- FUN-02: append-only operational targets; confirmed assignments remain unchanged.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regprocedure('public.f2_eval_session_save(date,bigint,uuid,jsonb)') is null or to_regclass('f2_eval_private.des_exit_scope') is null or to_regprocedure('public.f2_eval_synthetic_bindings(date)') is null then raise exception 'FUN02_PREREQUISITE';end if;end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.des_operational_adjustments(
 owner uuid not null,day date not null,request_id uuid not null,expected_revision bigint not null,revision bigint not null,
 site_id uuid not null,actor uuid not null,assignment_id text not null,trailer text not null,order_id text not null,line_id text not null,
 original_crates bigint not null,previous_crates bigint not null,new_crates bigint not null check(new_crates>=0),
 captured_crates bigint not null,reserved_crates bigint not null,pending_coverage bigint not null,reason text not null,created_at timestamptz not null,
 result jsonb not null,primary key(owner,request_id),unique(owner,day,revision)
);
alter table f2_eval_private.des_operational_adjustments enable row level security;
revoke all on f2_eval_private.des_operational_adjustments from public,anon,authenticated,service_role;
create function public.f2_eval_adjust_load(p_day date,p_expected bigint,p_request uuid,p_assignment text,p_crates bigint,p_reason text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;plan jsonb;rev bigint;prior f2_eval_private.des_operational_adjustments%rowtype;
 old_qty bigint;original bigint;captured bigint:=0;reserved bigint:=0;pending bigint:=0;qty bigint;covered bigint;c jsonb;cov jsonb;save_result jsonb;entry jsonb;reply jsonb;at_time timestamptz;
begin
 if p_day is null or p_expected is null or p_expected<0 or p_request is null or coalesce(btrim(p_assignment),'')='' or p_crates is null or p_crates<0 or p_crates>2147483647 or p_reason is null or length(btrim(p_reason)) not between 1 and 500 then raise exception 'FUN02_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=own and s.day=p_day for update;
 if not found then raise exception 'FUN02_DENIED' using errcode='42501';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.des_exit_scope where actor=me and day=p_day and revoked_at is null and expires_at>clock_timestamp() for share;
 if not found or not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'FUN02_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN02_DENIED' using errcode='42501';end if;
 select * into prior from f2_eval_private.des_operational_adjustments a where a.owner=own and a.request_id=p_request;
 if found then
  if prior.day<>p_day or prior.expected_revision<>p_expected or prior.actor<>me or prior.assignment_id<>p_assignment or prior.new_crates<>p_crates or prior.reason<>btrim(p_reason) or prior.site_id<>site then raise exception 'FUN02_REQUEST_CONFLICT' using errcode='23505';end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 if rev<>p_expected then raise exception 'EVAL_REVISION_CONFLICT' using errcode='PT409';end if;
 select p into plan from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) p where p->>'id'=p_assignment;
 if plan is null or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=plan->>'trailer') then raise exception 'FUN02_ASSIGNMENT_INVALID' using errcode='23514';end if;
 if exists(select 1 from jsonb_array_elements(coalesce(payload->'issuedTickets','[]'::jsonb)) t where t->>'trailer'=plan->>'trailer')
 or exists(select 1 from jsonb_array_elements(coalesce(payload->'loadClosures','[]'::jsonb)) l where l->>'trailer'=plan->>'trailer')
 or exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=plan->>'trailer') then raise exception 'FUN02_LOAD_FROZEN' using errcode='23514';end if;
 original:=(plan->>'crates')::bigint;
 select a.new_crates into old_qty from f2_eval_private.des_operational_adjustments a where a.owner=own and a.day=p_day and a.assignment_id=p_assignment order by a.revision desc limit 1;
 old_qty:=coalesce(old_qty,original);
 cov:=public.f2_eval_synthetic_bindings(p_day);
 for c in select x from jsonb_array_elements(coalesce(payload->'captures','[]'::jsonb)) x where x->>'assignmentId'=p_assignment and not f2_eval_private.annulled(payload,x->>'id') loop
  qty:=(c->>'crates')::bigint;captured:=captured+qty;
  select coalesce((x->>'ordinaryQuantity')::bigint,0)+coalesce((x->>'excessQuantity')::bigint,0) into covered from jsonb_array_elements(coalesce(cov->'coverage','[]'::jsonb)) x where x->>'captureId'=c->>'id' and x->>'status'='covered';
  if found then if covered<>qty then raise exception 'FUN02_COVERAGE_INVALID' using errcode='23514';end if;reserved:=reserved+covered;else pending:=pending+qty;end if;
 end loop;
 if p_crates<captured then raise exception 'FUN02_BELOW_CAPTURED' using errcode='23514';end if;
 at_time:=clock_timestamp();
 save_result:=public.f2_eval_session_save(p_day,p_expected,p_request,payload);
 entry:=jsonb_build_object('assignmentId',p_assignment,'trailer',plan->>'trailer','orderId',plan->>'orderId','lineId',plan->>'lineId','siteId',site,'actorId',me,'originalCrates',original,'previousCrates',old_qty,'newCrates',p_crates,'capturedCrates',captured,'reservedCrates',reserved,'pendingCoverage',pending,'reason',btrim(p_reason),'at',at_time,'revision',(save_result->>'revision')::bigint);
 reply:=jsonb_build_object('mode','evaluation','revision',(save_result->>'revision')::bigint,'replayed',false,'adjustment',entry);
 insert into f2_eval_private.des_operational_adjustments values(own,p_day,p_request,p_expected,(save_result->>'revision')::bigint,site,me,p_assignment,plan->>'trailer',plan->>'orderId',plan->>'lineId',original,old_qty,p_crates,captured,reserved,pending,btrim(p_reason),at_time,reply);
 return reply;
end$$;
create function public.f2_eval_load_adjustments(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;rev bigint;events jsonb;
begin
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=own and s.day=p_day for update;
 if not found then raise exception 'FUN02_DENIED' using errcode='42501';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'FUN02_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN02_DENIED' using errcode='42501';end if;
 select coalesce(jsonb_agg(a.result->'adjustment' order by a.revision),'[]'::jsonb) into events from f2_eval_private.des_operational_adjustments a where a.owner=own and a.day=p_day and a.site_id=site;
 return jsonb_build_object('revision',rev,'adjustments',events);
end$$;
revoke all on function public.f2_eval_adjust_load(date,bigint,uuid,text,bigint,text),public.f2_eval_load_adjustments(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_adjust_load(date,bigint,uuid,text,bigint,text),public.f2_eval_load_adjustments(date) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;

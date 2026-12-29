\set ON_ERROR_STOP on
-- EXCLUSIVELY disposable local QA: simulated evidence, never physical dispatch.
do $$ begin if current_database()<>'f56a7qa' or current_setting('port')<>'58492' or inet_server_addr()<>'127.0.0.1'::inet or not exists(select 1 from public.f56a7_qa_marker) then raise exception 'isolated QA required'; end if; end $$;
create table f56_planning.qa_simulated_captures(event_id uuid primary key,program_id uuid not null,revision bigint not null,assignment_id uuid not null,payload jsonb not null,created_at timestamptz not null default now(),foreign key(program_id,revision,assignment_id) references f56_planning.assignments(program_id,revision,id));
alter table f56_planning.qa_simulated_captures enable row level security;
create policy f56a9_fixture_select on f56_planning.qa_simulated_captures for select to authenticated using(true);
create policy f56a9_fixture_insert on f56_planning.qa_simulated_captures for insert to authenticated with check(true);
grant select,insert on f56_planning.qa_simulated_captures to authenticated;
create function public.f56a9_qa_save_captures(p_day date,p_program uuid,p_events jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb; e jsonb; old jsonb; n integer:=0; assignment uuid; event uuid;
begin
 if current_database()<>'f56a7qa' or current_setting('port')<>'58492' or p_day<>'2026-01-01'::date or p_program<>'20000000-0000-0000-0000-000000000009'::uuid or jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events)>100 then raise exception 'qa.invalid_capture' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(31856,3);
 snapshot:=f56_planning.authorized_read_program(p_day,p_program);
 perform f56_planning.check_batch_references(p_day,jsonb_build_array(jsonb_build_object('id',p_program,'distributions',snapshot->'distributions')),'WRITE');
 for e in select x from jsonb_array_elements(p_events) x loop
  if not exists(select 1 from f56_planning.assignments a join f56_planning.distributions d on d.program_id=a.program_id and d.revision=a.revision and d.id=a.distribution_id join f56_planning.demands dm on dm.id=d.demand_id where a.program_id=p_program and a.revision=(snapshot->>'revision')::bigint and a.id=(e->>'assignmentId')::uuid and dm.unit=e->>'unit' and lower(dm.component)=e->>'component') then raise exception 'qa.capture_component_mismatch' using errcode='23514'; end if;
 end loop;
 for e in select x from jsonb_array_elements(p_events) x loop
  if jsonb_typeof(e)<>'object' or e->>'source'<>'SIMULATED_QA' or e->>'day'<>p_day::text or jsonb_typeof(e->'quantity')<>'number' or (e->>'quantity') !~ '^[1-9][0-9]*$' or jsonb_typeof(e->'grossKg')<>'number' or jsonb_typeof(e->'tareKg')<>'number' or (e->>'tareKg')::numeric<0 or (e->>'grossKg')::numeric<=(e->>'tareKg')::numeric or length(coalesce(e->>'capturedAt',''))<10 then raise exception 'qa.invalid_capture' using errcode='22023'; end if;
  event:=(e->>'id')::uuid;assignment:=(e->>'assignmentId')::uuid;
  if not exists(select 1 from f56_planning.assignments a where a.program_id=p_program and a.revision=(snapshot->>'revision')::bigint and a.id=assignment) then raise exception 'qa.assignment_missing' using errcode='23514'; end if;
  select payload into old from f56_planning.qa_simulated_captures where event_id=event;
  if found then if old<>e then raise exception 'qa.capture_id_conflict' using errcode='23505'; end if;
  else insert into f56_planning.qa_simulated_captures(event_id,program_id,revision,assignment_id,payload) values(event,p_program,(snapshot->>'revision')::bigint,assignment,e);n:=n+1; end if;
 end loop;
 return jsonb_build_object('saved',n,'source','SIMULATED_QA','physical','not_recorded');
end $$;
create function public.f56a9_qa_list_captures(p_day date,p_program uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb;
begin
 if current_database()<>'f56a7qa' or current_setting('port')<>'58492' or p_day<>'2026-01-01'::date or p_program<>'20000000-0000-0000-0000-000000000009'::uuid then raise exception 'qa.invalid_capture' using errcode='22023'; end if;
 snapshot:=f56_planning.authorized_read_program(p_day,p_program);
 return jsonb_build_object('source','SIMULATED_QA','physical','not_recorded','events',coalesce((select jsonb_agg(payload order by created_at,event_id) from f56_planning.qa_simulated_captures where program_id=p_program),'[]'::jsonb));
end $$;
-- Fail closed for any later programming revision while QA captures exist.
create function f56_planning.qa_protect_captured_program() returns trigger language plpgsql security invoker set search_path='' as $$
begin if exists(select 1 from f56_planning.qa_simulated_captures where program_id=new.program_id) then raise exception 'qa.simulated_captures_protected' using errcode='55000'; end if; return new; end $$;
create trigger f56a9_qa_protect before insert on f56_planning.revisions for each row execute function f56_planning.qa_protect_captured_program();
revoke all on function public.f56a9_qa_save_captures(date,uuid,jsonb),public.f56a9_qa_list_captures(date,uuid) from public,anon,service_role;
grant execute on function public.f56a9_qa_save_captures(date,uuid,jsonb),public.f56a9_qa_list_captures(date,uuid) to authenticated;

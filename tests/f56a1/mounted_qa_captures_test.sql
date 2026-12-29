\set ON_ERROR_STOP on
begin;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
do $$ declare aid uuid; rev bigint; e jsonb; r jsonb; begin
 select max(revision) into rev from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000009';
 select id into aid from f56_planning.assignments where program_id='20000000-0000-0000-0000-000000000009' and revision=rev order by sequence limit 1;
 if aid is null then raise exception 'fixture assignment missing'; end if;
 e:=jsonb_build_object('id','a9000000-0000-0000-0000-000000000001','assignmentId',aid,'source','SIMULATED_QA','day','2026-01-01','unit','JABAS','component','quantity','quantity',1,'grossKg',10,'tareKg',1,'capturedAt','2026-01-01T12:00:00Z');
 r:=public.f56a9_qa_save_captures('2026-01-01','20000000-0000-0000-0000-000000000009',jsonb_build_array(e));if r->>'saved'<>'1' then raise exception 'capture missing'; end if;
 r:=public.f56a9_qa_save_captures('2026-01-01','20000000-0000-0000-0000-000000000009',jsonb_build_array(e));if r->>'saved'<>'0' then raise exception 'duplicate capture'; end if;
 begin perform public.f56a9_qa_save_captures('2026-01-01','20000000-0000-0000-0000-000000000009',jsonb_build_array(jsonb_set(e,'{quantity}','2')));raise exception 'changed duplicate accepted';exception when unique_violation then null;end;
 begin perform public.f56a9_qa_save_captures('2026-01-01','20000000-0000-0000-0000-000000000009',jsonb_build_array(jsonb_set(e,'{id}','"a9000000-0000-0000-0000-000000000002"'),jsonb_set(e,'{source}','"REAL"')));raise exception 'invalid batch accepted';exception when invalid_parameter_value then null;end;
 if exists(select 1 from f56_planning.qa_simulated_captures where event_id='a9000000-0000-0000-0000-000000000002') then raise exception 'partial batch persisted'; end if;
 begin insert into f56_planning.revisions(program_id,revision,actor_id) values('20000000-0000-0000-0000-000000000009',rev+1,'00000000-0000-0000-0000-000000000001');raise exception 'captured program changed';exception when object_not_in_prerequisite_state then null;end;
 r:=public.f56a9_qa_list_captures('2026-01-01','20000000-0000-0000-0000-000000000009');if jsonb_array_length(r->'events')<>1 or r->>'physical'<>'not_recorded' then raise exception 'archive invalid';end if;
 if exists(select 1 from f56_planning.dispatch_weighing_refs) then raise exception 'physical ref created';end if;
end $$;
reset role;
reset session authorization;
rollback;
select 'F56A9_SIMULATED_CAPTURE_PASS';

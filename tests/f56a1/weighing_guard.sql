\set ON_ERROR_STOP on
-- Fixture state after guards_race: program 1 revision 5, program 2 revision 1.
insert into f56_planning.dispatch_weighing_refs(event_id,program_id,revision,assignment_id)
values('90000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',5,'50000000-0000-0000-0000-000000000001');
do $$ begin
 if has_table_privilege('authenticated','f56_planning.dispatch_weighing_refs','SELECT') or
    has_function_privilege('authenticated','f56_planning.protect_weighed_assignment()','EXECUTE') then raise exception 'weighing guard exposed'; end if;
 begin
  perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000002','2026-12-11',
   jsonb_set(public.test_items(5),'{0,distributions,0,assignments,0,quantity}','9'));
  set constraints all immediate;
  raise exception 'weighed assignment changed';
 exception when object_not_in_prerequisite_state then null; end;
 if (select max(revision) from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000001')<>5 then raise exception 'weighing guard rollback failed'; end if;
 if exists(select 1 from f56_planning.receipts where request_id='90000000-0000-0000-0000-000000000002') then raise exception 'guard left receipt'; end if;
 begin
  delete from f56_planning.dispatch_weighing_refs where event_id='90000000-0000-0000-0000-000000000001';
  raise exception 'reference deletion accepted';
 exception when object_not_in_prerequisite_state then null; end;
end $$;
-- Unchanged weighed assignment can be carried into a new revision.
select f56_planning.save_batch('00000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000003','2026-12-11',public.test_items(5));
do $$ begin
 begin
  insert into f56_planning.dispatch_weighing_refs(event_id,program_id,revision,assignment_id)
  values('90000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000001',5,'50000000-0000-0000-0000-000000000001');
  raise exception 'stale reference accepted';
 exception when serialization_failure then null; end;
end $$;
select 'F56A5_WEIGHING_GUARD_PASS';
-- Closed dispatch-weighing reference foundation. This does NOT capture a weight
-- or connect P06. No application grants or productive execution are enabled.
create table f56_planning.dispatch_weighing_refs (
 event_id uuid primary key,
 program_id uuid not null,
 revision bigint not null,
 assignment_id uuid not null,
 created_at timestamptz not null default now(),
 foreign key(program_id,revision,assignment_id)
  references f56_planning.assignments(program_id,revision,id) on delete restrict
);
alter table f56_planning.dispatch_weighing_refs enable row level security;
revoke all on f56_planning.dispatch_weighing_refs from public,anon,authenticated,service_role;

-- Every future capture implementation must insert its reference atomically and
-- participate in the same lock. This primitive cannot prove external captures.
create function f56_planning.lock_dispatch_weighing_ref() returns trigger
language plpgsql security invoker set search_path='' as $$
declare current_revision bigint;
begin
 perform pg_advisory_xact_lock(31856,3);
 select max(revision) into current_revision from f56_planning.revisions where program_id=new.program_id;
 if current_revision is distinct from new.revision then
  raise exception 'planning.stale_weighing_reference' using errcode='40001';
 end if;
 return new;
end $$;
create trigger f56_dispatch_ref_insert before insert on f56_planning.dispatch_weighing_refs
for each row execute function f56_planning.lock_dispatch_weighing_ref();

create function f56_planning.reject_dispatch_ref_mutation() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'planning.weighing_reference_immutable' using errcode='55000'; end $$;
create trigger f56_dispatch_ref_immutable before update or delete on f56_planning.dispatch_weighing_refs
for each row execute function f56_planning.reject_dispatch_ref_mutation();

-- An appended planning snapshot may modify other assignments; a referenced
-- assignment and its source linkage remain unchanged. Distribution quantity may
-- change if the writer's existing assignment limits still hold.
create function f56_planning.protect_weighed_assignment() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if exists (
  select 1 from f56_planning.dispatch_weighing_refs w
  left join f56_planning.assignments old_a on old_a.program_id=new.program_id and old_a.revision=new.revision-1 and old_a.id=w.assignment_id
  left join f56_planning.assignments new_a on new_a.program_id=new.program_id and new_a.revision=new.revision and new_a.id=w.assignment_id
  left join f56_planning.distributions old_d on old_d.program_id=old_a.program_id and old_d.revision=old_a.revision and old_d.id=old_a.distribution_id
  left join f56_planning.distributions new_d on new_d.program_id=new_a.program_id and new_d.revision=new_a.revision and new_d.id=new_a.distribution_id
  where w.program_id=new.program_id and w.revision<new.revision and (
   old_a.id is null or new_a.id is null or old_d.id is null or new_d.id is null
   or row(old_a.distribution_id,old_a.resource_system,old_a.resource_id,old_a.quantity,old_a.sequence)
      is distinct from row(new_a.distribution_id,new_a.resource_system,new_a.resource_id,new_a.quantity,new_a.sequence)
   or row(old_d.demand_id,old_d.route_id,old_d.route_line_id,old_d.purchase_order_id,old_d.purchase_order_item_id,old_d.destination_id,old_d.route_version)
      is distinct from row(new_d.demand_id,new_d.route_id,new_d.route_line_id,new_d.purchase_order_id,new_d.purchase_order_item_id,new_d.destination_id,new_d.route_version)
  )
 ) then raise exception 'planning.weighed_assignment_protected' using errcode='55000'; end if;
 return null;
end $$;
create constraint trigger f56_weighed_assignment_guard after insert on f56_planning.revisions
 deferrable initially deferred for each row execute function f56_planning.protect_weighed_assignment();
revoke all on function f56_planning.lock_dispatch_weighing_ref(),f56_planning.reject_dispatch_ref_mutation(),f56_planning.protect_weighed_assignment() from public,anon,authenticated,service_role;
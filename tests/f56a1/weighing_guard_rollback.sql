drop trigger f56_weighed_assignment_guard on f56_planning.revisions;
drop trigger f56_dispatch_ref_immutable on f56_planning.dispatch_weighing_refs;
drop trigger f56_dispatch_ref_insert on f56_planning.dispatch_weighing_refs;
drop function f56_planning.protect_weighed_assignment();
drop function f56_planning.reject_dispatch_ref_mutation();
drop function f56_planning.lock_dispatch_weighing_ref();
drop table f56_planning.dispatch_weighing_refs;
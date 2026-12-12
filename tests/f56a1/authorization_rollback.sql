drop function f56_planning.check_receipt_scope(date,uuid);
drop function f56_planning.check_batch_scope(date,jsonb);
drop function f56_planning.check_batch_references(date,jsonb,text);
drop function f56_planning.require_reference(uuid,date,text,text,text);
drop table f56_planning.reference_scopes;
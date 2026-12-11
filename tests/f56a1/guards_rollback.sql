drop function f56_planning.save_batch(uuid,uuid,date,jsonb);
alter function f56_planning.save_batch_core_f56a2(uuid,uuid,date,jsonb) rename to save_batch;
drop function f56_planning.require_live_identity();
drop table f56_planning.destination_policy;

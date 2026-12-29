\set ON_ERROR_STOP on
INSERT INTO f31_ledger.day_lock VALUES ('2030-01-01');
INSERT INTO f31_ledger.demand VALUES ('d1','v1','male','JABAS',30);
INSERT INTO f31_ledger.resource VALUES ('r1','source-1','male','JABAS',25);
INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0);
INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r1');
INSERT INTO f32_lab.order_ref VALUES ('2030-01-01','d1','o1');
INSERT INTO f32_lab.truck_ref VALUES ('2030-01-01','t1');
SELECT f32_lab.save_program('p1','2030-01-01','d1','r1','v1',0,20,'[{"order":"o1","truck":"t1","quantity":15}]');

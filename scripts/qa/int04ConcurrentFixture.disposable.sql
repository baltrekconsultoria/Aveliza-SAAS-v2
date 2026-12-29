-- INT04 race fixture: disposable PG only, committed to permit two connections.
INSERT INTO public.profiles(id,is_active,role) VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,'administrator');
INSERT INTO t2.inventory_buckets
  (id,scope_id,location_id,zone,lot_ref,product_ref,variant_ref,unit,physical_qty)
VALUES
  ('70000000-0000-4000-8000-000000000001','SYNTHETIC','STOCK-A','STOCK','LOT-RACE','POLLO','TEST','UND',10);
INSERT INTO t2.inventory_demands
 (id,external_order_id,external_line_id,product_ref,variant_ref,unit,pending_qty)
VALUES
 ('80000000-0000-4000-8000-000000000001','SYNTH-A','LINE','POLLO','TEST','UND',8),
 ('80000000-0000-4000-8000-000000000002','SYNTH-B','LINE','POLLO','TEST','UND',8);

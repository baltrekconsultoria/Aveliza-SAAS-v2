\set ON_ERROR_STOP on
INSERT INTO persist06_cloud_identity.profiles(id,is_active,role) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,'administrator'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,'administrator'),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd',true,'driver');
INSERT INTO persist06_cloud_identity.fleet_units(id,status) VALUES
 ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1','active'),('cccccccc-cccc-4ccc-8ccc-ccccccccccc2','active');
INSERT INTO persist06_cloud_inventory.loads(id,fleet_unit_id) VALUES
 ('60000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-ccccccccccc1'),('60000000-0000-4000-8000-000000000002','cccccccc-cccc-4ccc-8ccc-ccccccccccc2');
INSERT INTO persist06_cloud_ops.loads(id,capacity_jabas,capacity_revision) SELECT id,10,'CAP1' FROM persist06_cloud_inventory.loads;
INSERT INTO persist06_cloud_ops.grants SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,op FROM persist06_cloud_ops.loads CROSS JOIN unnest(ARRAY['ASSIGN','CANCEL','REASSIGN','READ']) op;
INSERT INTO persist06_cloud_ops.grants SELECT 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',id,'READ' FROM persist06_cloud_ops.loads;
INSERT INTO persist06_cloud_inventory.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) VALUES
 ('10000000-0000-4000-8000-000000000001','SYNTHETIC_QA','STOCK','STOCK','QA-LOT','QA-P','JABAS',10);
INSERT INTO persist06_cloud_inventory.inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) VALUES
 ('20000000-0000-4000-8000-000000000001','QA-O1','QA-L1','QA-P','JABAS',10);
INSERT INTO persist06_cloud_ops.demand_sources VALUES('20000000-0000-4000-8000-000000000001','QA-R1');

INSERT INTO persist06_cloud_ops.dispatch_offers(load_id,demand_id,bucket_id) SELECT l.id,d.id,b.id FROM persist06_cloud_ops.loads l CROSS JOIN persist06_cloud_inventory.inventory_demands d CROSS JOIN persist06_cloud_inventory.inventory_buckets b;

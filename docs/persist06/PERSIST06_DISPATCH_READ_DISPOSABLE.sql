-- PERSIST-06C.1. Local review only; no hosted migrations.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regprocedure('persist06_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
-- Explicit fixture source binding: no arbitrary bucket or demand from UI.
CREATE TABLE persist06_qa.dispatch_offers(
 load_id uuid NOT NULL REFERENCES persist06_qa.loads(id),
 demand_id uuid NOT NULL REFERENCES t2.inventory_demands(id),
 bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id),
 PRIMARY KEY(load_id,demand_id,bucket_id)
);
ALTER TABLE persist06_qa.dispatch_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_qa.dispatch_offers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_qa.dispatch_offers FROM PUBLIC,anon,authenticated,service_role,persist06_gateway;
GRANT SELECT ON persist06_qa.dispatch_offers TO persist06_executor;
CREATE POLICY executor_read ON persist06_qa.dispatch_offers FOR SELECT TO persist06_executor USING(true);
CREATE FUNCTION persist06_qa.dispatch_snapshot(a uuid,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; src persist06_qa.loads%ROWTYPE; used numeric; offers jsonb; assignments jsonb;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT(p?'load_id') OR p-'load_id'<>'{}'::jsonb THEN RAISE EXCEPTION 'P06C_BAD_REQUEST'; END IF;
 l:=(p->>'load_id')::uuid;
 IF NOT persist06_qa.allowed(a,l,'READ') THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT * INTO src FROM persist06_qa.loads WHERE id=l;
 IF NOT FOUND THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT coalesce(sum(jabas),0) INTO used FROM persist06_qa.assignments WHERE load_id=l AND state='ACTIVE';
 SELECT coalesce(jsonb_agg(jsonb_build_object('bucket_id',b.id,'demand_id',d.id,'product_ref',b.product_ref,'order_ref',d.external_order_id,'line_ref',d.external_line_id,'source_revision',ds.revision,'available',b.physical_qty-b.reserved_qty,'pending',d.pending_qty,'bucket_version',b.version,'demand_version',d.version) ORDER BY b.id,d.id),'[]'::jsonb)
 INTO offers FROM persist06_qa.dispatch_offers o JOIN t2.inventory_buckets b ON b.id=o.bucket_id JOIN t2.inventory_demands d ON d.id=o.demand_id JOIN persist06_qa.demand_sources ds ON ds.demand_id=d.id
 WHERE o.load_id=l AND b.scope_id='SYNTHETIC_QA' AND b.zone='STOCK' AND b.unit='JABAS' AND d.unit='JABAS' AND (b.product_ref,b.variant_ref,b.size_ref,b.sex,b.condition_ref,b.unit) IS NOT DISTINCT FROM (d.product_ref,d.variant_ref,d.size_ref,d.sex,d.condition_ref,d.unit);
 SELECT coalesce(jsonb_agg(jsonb_build_object('assignment_id',x.id,'reservation_id',x.reservation_id,'jabas',x.jabas,'assignment_version',x.version,'reservation_version',r.version,'reservation_status',r.status) ORDER BY x.id),'[]'::jsonb)
 INTO assignments FROM persist06_qa.assignments x JOIN t2.inventory_reservations r ON r.id=x.reservation_id WHERE x.load_id=l AND x.state='ACTIVE';
 RETURN jsonb_build_object('ok',true,'operation','SNAPSHOT','request_key',k,'load_id',l,'version',src.version,'capacity_revision',src.capacity_revision,'capacity',src.capacity_jabas,'used',used,'state',src.state,'can_assign',persist06_qa.allowed(a,l,'ASSIGN'),'can_cancel',persist06_qa.allowed(a,l,'CANCEL'),'offers',offers,'assignments',assignments);
END $$;
REVOKE ALL ON FUNCTION persist06_qa.dispatch_snapshot(uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist06_qa.dispatch_snapshot(uuid,jsonb,uuid) TO persist06_executor;
COMMIT;

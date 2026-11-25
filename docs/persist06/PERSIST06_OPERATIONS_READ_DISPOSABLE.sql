-- C.2 first connected reception and reparto slice. Review-only disposable DB.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regclass('persist06_qa.dispatch_offers') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
CREATE TABLE persist06_qa.reception_contexts(
 lot_id uuid PRIMARY KEY REFERENCES persist06_qa.reception_lots(id),
 ticket_id uuid NOT NULL UNIQUE REFERENCES persist06_qa.reception_tickets(id),
 container_id uuid NOT NULL,bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id),arrival_ref text NOT NULL
);
ALTER TABLE persist06_qa.reception_contexts ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_qa.reception_contexts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_qa.reception_contexts FROM PUBLIC,anon,authenticated,service_role,persist06_gateway;
GRANT SELECT ON persist06_qa.reception_contexts TO persist06_executor;
CREATE POLICY executor_read ON persist06_qa.reception_contexts FOR SELECT TO persist06_executor USING(true);
CREATE FUNCTION persist06_qa.reception_snapshot(a uuid,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; result jsonb;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT(p?'lot_id') OR p-'lot_id'<>'{}'::jsonb THEN RAISE EXCEPTION 'P06C_BAD_REQUEST'; END IF;
 l:=(p->>'lot_id')::uuid;
 IF NOT persist06_qa.reception_allowed(a,l,'READ') THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT jsonb_build_object('ok',true,'operation','SNAPSHOT','request_key',k,'lot_id',x.id,'purchase_order_id',x.purchase_order_id,'purchase_order_item_id',x.purchase_order_item_id,'source_revision',x.source_revision,'product_ref',x.product_ref,'lot_version',x.version,'ticket_id',t.id,'ticket_version',t.version,'ticket_status',t.status,'day_closed',t.day_closed,'container_id',c.container_id,'bucket_id',b.id,'bucket_version',b.version,'physical',b.physical_qty,'arrival_ref',c.arrival_ref,
 'permissions',jsonb_build_object('correct',persist06_qa.reception_allowed(a,l,'CORRECT'),'record',persist06_qa.reception_allowed(a,l,'RECORD'),'close',persist06_qa.reception_allowed(a,l,'CLOSE'),'receive',persist06_qa.reception_allowed(a,l,'RECEIVE')),
 'products',(SELECT coalesce(jsonb_agg(product_ref ORDER BY product_ref),'[]'::jsonb) FROM persist06_qa.reception_products),
 'corrections',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',z.id,'product_ref',z.product_ref,'dimension',z.dimension,'crates',z.crates,'density',z.density) ORDER BY z.source_version),'[]'::jsonb) FROM persist06_qa.reception_corrections z WHERE z.lot_id=l),
 'evidence',(SELECT coalesce(jsonb_agg(e.id ORDER BY e.id),'[]'::jsonb) FROM persist06_qa.reception_evidence e WHERE e.ticket_id=t.id AND e.fixture_only AND NOT EXISTS(SELECT 1 FROM persist06_qa.reception_weighings w WHERE w.evidence_id=e.id)),
 'weighings',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'net_weight_kg',w.net_weight_kg,'actual_birds',w.actual_birds,'crates',w.crates,'received',i.weighing_id IS NOT NULL) ORDER BY w.id),'[]'::jsonb) FROM persist06_qa.reception_weighings w LEFT JOIN persist06_qa.reception_intakes i ON i.weighing_id=w.id WHERE w.ticket_id=t.id))
 INTO result FROM persist06_qa.reception_lots x JOIN persist06_qa.reception_contexts c ON c.lot_id=x.id JOIN persist06_qa.reception_tickets t ON t.id=c.ticket_id AND t.lot_id=x.id JOIN t2.inventory_buckets b ON b.id=c.bucket_id
 WHERE x.id=l AND x.scope='SYNTHETIC_QA' AND x.native_unit='JABAS' AND b.scope_id='SYNTHETIC_QA' AND b.zone='TEMPORAL' AND b.unit='JABAS' AND b.lot_ref=l::text AND b.product_ref=x.product_ref;
 IF result IS NULL THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 RETURN result;
END $$;
-- Explicit single authorized TEMPORAL destination per dispatched line.
-- Provisioned by test setup, never by the gateway or the browser.
CREATE TABLE persist06_qa.route_return_targets(
 line_id uuid PRIMARY KEY REFERENCES persist06_qa.route_lines(id),
 destination_bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id)
);
ALTER TABLE persist06_qa.route_return_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_qa.route_return_targets FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_qa.route_return_targets FROM PUBLIC,anon,authenticated,service_role,persist06_gateway;
GRANT SELECT ON persist06_qa.route_return_targets TO persist06_executor;
CREATE POLICY executor_read ON persist06_qa.route_return_targets FOR SELECT TO persist06_executor USING(true);
CREATE FUNCTION persist06_qa.route_snapshot(a uuid,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r uuid; result jsonb;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT(p?'route_id') OR p-'route_id'<>'{}'::jsonb THEN RAISE EXCEPTION 'P06C_BAD_REQUEST'; END IF;
 r:=(p->>'route_id')::uuid;
 IF NOT persist06_qa.route_allowed(a,r,'READ') THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT jsonb_build_object('ok',true,'operation','SNAPSHOT','request_key',k,'route_id',x.id,'version',x.version,
 'permissions',jsonb_build_object('arrive',persist06_qa.route_allowed(a,r,'ARRIVE'),'deliver',persist06_qa.route_allowed(a,r,'DELIVER'),'return',persist06_qa.route_allowed(a,r,'RETURN'),'handoff',persist06_qa.route_allowed(a,r,'HANDOFF'),'relocate',persist06_qa.route_allowed(a,r,'RELOCATE'),'accept',persist06_qa.route_allowed(a,r,'ACCEPT')),
 'stops',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'order_ref',s.order_ref,'customer_ref',s.customer_ref,'planned_sequence',s.planned_sequence,'actual_sequence',s.actual_sequence) ORDER BY s.planned_sequence),'[]'::jsonb) FROM persist06_qa.route_stops s WHERE s.route_id=r),
 'evidence',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'purpose',e.purpose) ORDER BY e.id),'[]'::jsonb) FROM persist06_qa.route_evidence e WHERE e.route_id=r AND e.fixture_only AND NOT EXISTS(SELECT 1 FROM persist06_qa.route_events ev WHERE ev.evidence_id=e.id)),
 'lines',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',ln.id,'stop_id',s.id,'version',ln.version,'product_ref',b.product_ref,'loaded',rl.quantity,'available',rl.quantity+coalesce((SELECT sum(CASE WHEN ev.operation='RETURN' THEN ev.quantity WHEN ev.operation IN ('DELIVER','RELOCATE','HANDOFF') THEN -ev.quantity ELSE 0 END) FROM persist06_qa.route_events ev WHERE ev.line_id=ln.id),0),'delivery_key',(SELECT ev.request_key FROM persist06_qa.route_events ev WHERE ev.line_id=ln.id AND ev.operation='DELIVER'),'delivered',(SELECT coalesce(sum(ev.quantity),0) FROM persist06_qa.route_events ev WHERE ev.line_id=ln.id AND ev.operation='DELIVER'),'returned',(SELECT coalesce(sum(ev.quantity),0) FROM persist06_qa.route_events ev WHERE ev.line_id=ln.id AND ev.operation='RETURN')) ORDER BY ln.id),'[]'::jsonb)
 FROM persist06_qa.route_lines ln JOIN persist06_qa.route_stops s ON s.id=ln.stop_id JOIN persist06_qa.assignments aa ON aa.id=ln.assignment_id AND aa.load_id=x.load_id AND aa.reservation_id=ln.reservation_id AND aa.state='ACTIVE' JOIN t2.inventory_reservations rr ON rr.id=ln.reservation_id AND rr.status='DEPARTED' JOIN t2.inventory_reservation_lines rl ON rl.reservation_id=ln.reservation_id AND rl.demand_id=ln.demand_id AND rl.bucket_id=ln.bucket_id JOIN t2.inventory_buckets b ON b.id=ln.bucket_id JOIN t2.inventory_demands d ON d.id=ln.demand_id AND d.external_order_id=s.order_ref WHERE s.route_id=r AND b.scope_id='SYNTHETIC_QA' AND b.unit='JABAS'))
 INTO result FROM persist06_qa.route_runs x JOIN persist06_qa.loads l ON l.id=x.load_id AND l.state='LOCKED' WHERE x.id=r;
 IF result IS NULL THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 -- Project only recipients compatible with the visible source line and an
 -- already visited different customer. Do not disclose other routes or orders.
 result:=result||jsonb_build_object('recipients',(
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',rec.id,'line_id',ln.id,'stop_id',dest.id,'order_ref',dest.order_ref,'customer_ref',dest.customer_ref,'pending',target.pending_qty,'version',target.version,'source_revision',rec.source_revision) ORDER BY ln.id,rec.id),'[]'::jsonb)
 FROM jsonb_array_elements(result->'lines') visible
 JOIN persist06_qa.route_lines ln ON ln.id=(visible->>'id')::uuid
 JOIN persist06_qa.route_stops src ON src.id=ln.stop_id AND src.route_id=r
 JOIN t2.inventory_demands source ON source.id=ln.demand_id
 JOIN persist06_qa.route_stops dest ON dest.route_id=r AND dest.customer_ref<>src.customer_ref AND dest.actual_sequence IS NOT NULL
 JOIN persist06_qa.route_recipients rec ON rec.stop_id=dest.id
 JOIN t2.inventory_demands target ON target.id=rec.source_demand_id AND target.external_order_id=dest.order_ref
 WHERE persist06_qa.route_allowed(a,r,'RELOCATE') AND src.actual_sequence IS NOT NULL AND (visible->>'available')::bigint>0 AND target.pending_qty>0
 AND (target.product_ref,target.variant_ref,target.size_ref,target.sex,target.condition_ref,target.unit) IS NOT DISTINCT FROM (source.product_ref,source.variant_ref,source.size_ref,source.sex,source.condition_ref,source.unit)
 ),'handoffs',(
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'line_id',ln.id,'quantity',h.quantity,'accepted',h.accepted_key IS NOT NULL,
 'destination',CASE WHEN persist06_qa.route_allowed(a,r,'ACCEPT') AND h.accepted_key IS NULL AND b.id IS NOT NULL THEN jsonb_build_object('bucket_id',b.id,'location_ref',b.location_id,'version',b.version,'physical',b.physical_qty) ELSE NULL END) ORDER BY h.id),'[]'::jsonb)
 FROM jsonb_array_elements(result->'lines') visible
 JOIN persist06_qa.route_lines ln ON ln.id=(visible->>'id')::uuid
 JOIN persist06_qa.route_handoffs h ON h.line_id=ln.id
 JOIN t2.inventory_buckets src ON src.id=ln.bucket_id
 LEFT JOIN persist06_qa.route_return_targets rt ON rt.line_id=ln.id
 LEFT JOIN t2.inventory_buckets b ON b.id=rt.destination_bucket_id AND b.zone='TEMPORAL' AND b.scope_id='SYNTHETIC_QA'
 AND (b.scope_id,b.lot_ref,b.product_ref,b.variant_ref,b.size_ref,b.sex,b.condition_ref,b.unit) IS NOT DISTINCT FROM (src.scope_id,src.lot_ref,src.product_ref,src.variant_ref,src.size_ref,src.sex,src.condition_ref,src.unit)
 ));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION persist06_qa.reception_snapshot(uuid,jsonb,uuid),persist06_qa.route_snapshot(uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist06_qa.reception_snapshot(uuid,jsonb,uuid),persist06_qa.route_snapshot(uuid,jsonb,uuid) TO persist06_executor;
COMMIT;

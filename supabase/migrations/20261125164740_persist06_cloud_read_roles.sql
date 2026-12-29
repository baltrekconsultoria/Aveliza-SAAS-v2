-- PERSIST-06C.3.3b | Cloud private reader/gateway candidate, activation forbidden.
-- Schema-only migration 20261125163601 is prerequisite. Run in one transaction.
-- Never execute as a client. No LOGIN, passwords, fixture rows, mutations, or Auth/public policy changes.
DO $guard$ BEGIN
 IF current_setting('server_version_num')::int<170000 OR current_setting('server_version_num')::int>=180000
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)<>50
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_reader','aveliza_p06_cloud_ro','aveliza_p06_cloud_writer'))
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate'))
 THEN RAISE EXCEPTION 'P06_CLOUD_ROLE_PREFLIGHT_DENIED'; END IF;
END $guard$;
CREATE ROLE aveliza_p06_cloud_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE ROLE aveliza_p06_cloud_ro NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
-- The managed postgres migration actor may need SET permission to transfer ownership.
GRANT aveliza_p06_cloud_reader TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT USAGE ON SCHEMA persist06_cloud_identity,persist06_cloud_inventory,persist06_cloud_ops,persist06_cloud_gate TO aveliza_p06_cloud_reader;
GRANT USAGE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_ro;
-- Only the private reader needs pgcrypto HMAC; no Auth/profile privileges in this migration.
GRANT USAGE ON SCHEMA extensions TO aveliza_p06_cloud_reader;
GRANT SELECT ON persist06_cloud_identity.profiles TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_identity.profiles FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_identity.drivers TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_identity.drivers FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_identity.driver_fleet_assignments TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_identity.driver_fleet_assignments FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_inventory.loads TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_inventory.loads FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_inventory.operational_duties TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_inventory.operational_duties FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_buckets TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_inventory.inventory_buckets FOR SELECT TO aveliza_p06_cloud_reader USING (scope_id='SYNTHETIC_QA');
GRANT SELECT ON persist06_cloud_inventory.inventory_demands TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_inventory.inventory_demands FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_reservations TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_inventory.inventory_reservations FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_reservation_lines TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_inventory.inventory_reservation_lines FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.loads TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.loads FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.grants TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.grants FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.demand_sources TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.demand_sources FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.assignments TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.assignments FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.receipts TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.receipts FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.dispatch_offers TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.dispatch_offers FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_lots TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_lots FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_grants TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_grants FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_products TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_products FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_tickets TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_tickets FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_evidence TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_evidence FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_corrections TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_corrections FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_weighings TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_weighings FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_intakes TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_intakes FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_receipts TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_receipts FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_contexts TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.reception_contexts FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_runs TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_runs FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_stops TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_stops FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_lines TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_lines FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_grants TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_grants FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_evidence TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_evidence FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_recipients TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_recipients FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_events TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_events FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_handoffs TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_handoffs FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_ops.route_return_targets TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_ops.route_return_targets FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_gate.control TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_gate.control FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_gate.signing_key TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_gate.signing_key FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_gate.actor_bindings TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_gate.actor_bindings FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT SELECT ON persist06_cloud_gate.admissions TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_select ON persist06_cloud_gate.admissions FOR SELECT TO aveliza_p06_cloud_reader USING (true);
CREATE FUNCTION persist06_cloud_inventory.private_manager(p_actor uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $manager$
 SELECT EXISTS(SELECT 1 FROM persist06_cloud_identity.profiles p WHERE p.id=p_actor
              AND p.is_active=true AND p.role::text='administrator');
$manager$;

CREATE FUNCTION persist06_cloud_ops.allowed(a uuid,l uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_cloud_ops.grants g WHERE g.actor=a AND g.load_id=l AND g.operation=op AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
$$;

CREATE FUNCTION persist06_cloud_ops.reception_allowed(a uuid,l uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_grants g WHERE g.actor=a AND g.lot_id=l AND g.operation=op AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
$$;

CREATE FUNCTION persist06_cloud_ops.route_allowed(a uuid,r uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(
 SELECT 1 FROM persist06_cloud_ops.route_runs x JOIN persist06_cloud_inventory.loads l ON l.id=x.load_id JOIN persist06_cloud_identity.profiles p ON p.id=a
 JOIN persist06_cloud_ops.route_grants g ON g.actor=a AND g.route_id=x.id AND g.operation=op
 WHERE x.id=r AND p.is_active AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
 AND ((op IN ('ACCEPT','READ') AND coalesce(persist06_cloud_inventory.private_manager(a),false))
 OR (op<>'ACCEPT' AND p.role::text='driver' AND a=x.driver_id AND a=l.assigned_driver_profile_id AND l.fleet_unit_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM persist06_cloud_inventory.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER' AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
 AND (SELECT count(*) FROM persist06_cloud_identity.drivers dr JOIN persist06_cloud_identity.driver_fleet_assignments fa ON fa.driver_id=dr.id WHERE dr.profile_id=a AND dr.status='active' AND fa.fleet_unit_id=l.fleet_unit_id AND fa.start_date<=current_date AND fa.end_date IS NULL)=1)))
$$;

CREATE FUNCTION persist06_cloud_ops.receipt(a uuid,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r persist06_cloud_ops.receipts%ROWTYPE;
BEGIN
 IF a IS NULL OR k IS NULL THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6332);
 SELECT * INTO r FROM persist06_cloud_ops.receipts WHERE request_key=k AND actor=a;
 IF NOT FOUND OR NOT persist06_cloud_ops.allowed(a,r.load_id,'READ') OR (r.target_load_id IS NOT NULL AND NOT persist06_cloud_ops.allowed(a,r.target_load_id,'READ')) THEN RETURN NULL; END IF;
 RETURN r.result;
END $$;

CREATE FUNCTION persist06_cloud_ops.reception_receipt(a uuid,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r persist06_cloud_ops.reception_receipts%ROWTYPE;
BEGIN
 IF a IS NULL OR k IS NULL THEN RAISE EXCEPTION 'P06R_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6332);
 SELECT * INTO r FROM persist06_cloud_ops.reception_receipts WHERE request_key=k AND actor=a;
 IF NOT FOUND OR NOT persist06_cloud_ops.reception_allowed(a,r.lot_id,'READ') THEN RETURN NULL; END IF;
 RETURN r.result;
END $$;

CREATE FUNCTION persist06_cloud_ops.route_receipt(a uuid,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE e persist06_cloud_ops.route_events%ROWTYPE;
BEGIN
 IF a IS NULL OR k IS NULL THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6332);
 SELECT * INTO e FROM persist06_cloud_ops.route_events WHERE request_key=k AND actor=a;
 IF NOT FOUND OR NOT persist06_cloud_ops.route_allowed(a,e.route_id,'READ') THEN RETURN NULL; END IF;
 RETURN e.result;
END $$;

CREATE FUNCTION persist06_cloud_ops.dispatch_snapshot(a uuid,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; src persist06_cloud_ops.loads%ROWTYPE; used numeric; offers jsonb; assignments jsonb;
BEGIN
 IF a IS NULL OR k IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT(p?'load_id') OR p-'load_id'<>'{}'::jsonb THEN RAISE EXCEPTION 'P06C_BAD_REQUEST'; END IF;
 l:=(p->>'load_id')::uuid;
 IF NOT persist06_cloud_ops.allowed(a,l,'READ') THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT * INTO src FROM persist06_cloud_ops.loads WHERE id=l;
 IF NOT FOUND THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT coalesce(sum(jabas),0) INTO used FROM persist06_cloud_ops.assignments WHERE load_id=l AND state='ACTIVE';
 SELECT coalesce(jsonb_agg(jsonb_build_object('bucket_id',b.id,'demand_id',d.id,'product_ref',b.product_ref,'order_ref',d.external_order_id,'line_ref',d.external_line_id,'source_revision',ds.revision,'available',b.physical_qty-b.reserved_qty,'pending',d.pending_qty,'bucket_version',b.version,'demand_version',d.version) ORDER BY b.id,d.id),'[]'::jsonb)
 INTO offers FROM persist06_cloud_ops.dispatch_offers o JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=o.bucket_id JOIN persist06_cloud_inventory.inventory_demands d ON d.id=o.demand_id JOIN persist06_cloud_ops.demand_sources ds ON ds.demand_id=d.id
 WHERE o.load_id=l AND b.scope_id='SYNTHETIC_QA' AND b.zone='STOCK' AND b.unit='JABAS' AND d.unit='JABAS' AND (b.product_ref,b.variant_ref,b.size_ref,b.sex,b.condition_ref,b.unit) IS NOT DISTINCT FROM (d.product_ref,d.variant_ref,d.size_ref,d.sex,d.condition_ref,d.unit);
 SELECT coalesce(jsonb_agg(jsonb_build_object('assignment_id',x.id,'reservation_id',x.reservation_id,'jabas',x.jabas,'assignment_version',x.version,'reservation_version',r.version,'reservation_status',r.status) ORDER BY x.id),'[]'::jsonb)
 INTO assignments FROM persist06_cloud_ops.assignments x JOIN persist06_cloud_inventory.inventory_reservations r ON r.id=x.reservation_id WHERE x.load_id=l AND x.state='ACTIVE';
 RETURN jsonb_build_object('ok',true,'operation','SNAPSHOT','request_key',k,'load_id',l,'version',src.version,'capacity_revision',src.capacity_revision,'capacity',src.capacity_jabas,'used',used,'state',src.state,'can_assign',persist06_cloud_ops.allowed(a,l,'ASSIGN'),'can_cancel',persist06_cloud_ops.allowed(a,l,'CANCEL'),'offers',offers,'assignments',assignments);
END $$;

CREATE FUNCTION persist06_cloud_ops.reception_snapshot(a uuid,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; result jsonb;
BEGIN
 IF a IS NULL OR k IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT(p?'lot_id') OR p-'lot_id'<>'{}'::jsonb THEN RAISE EXCEPTION 'P06C_BAD_REQUEST'; END IF;
 l:=(p->>'lot_id')::uuid;
 IF NOT persist06_cloud_ops.reception_allowed(a,l,'READ') THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT jsonb_build_object('ok',true,'operation','SNAPSHOT','request_key',k,'lot_id',x.id,'purchase_order_id',x.purchase_order_id,'purchase_order_item_id',x.purchase_order_item_id,'source_revision',x.source_revision,'product_ref',x.product_ref,'lot_version',x.version,'ticket_id',t.id,'ticket_version',t.version,'ticket_status',t.status,'day_closed',t.day_closed,'container_id',c.container_id,'bucket_id',b.id,'bucket_version',b.version,'physical',b.physical_qty,'arrival_ref',c.arrival_ref,
 'permissions',jsonb_build_object('correct',persist06_cloud_ops.reception_allowed(a,l,'CORRECT'),'record',persist06_cloud_ops.reception_allowed(a,l,'RECORD'),'close',persist06_cloud_ops.reception_allowed(a,l,'CLOSE'),'receive',persist06_cloud_ops.reception_allowed(a,l,'RECEIVE')),
 'products',(SELECT coalesce(jsonb_agg(product_ref ORDER BY product_ref),'[]'::jsonb) FROM persist06_cloud_ops.reception_products),
 'corrections',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',z.id,'product_ref',z.product_ref,'dimension',z.dimension,'crates',z.crates,'density',z.density) ORDER BY z.source_version),'[]'::jsonb) FROM persist06_cloud_ops.reception_corrections z WHERE z.lot_id=l),
 'evidence',(SELECT coalesce(jsonb_agg(e.id ORDER BY e.id),'[]'::jsonb) FROM persist06_cloud_ops.reception_evidence e WHERE e.ticket_id=t.id AND e.fixture_only AND NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_weighings w WHERE w.evidence_id=e.id)),
 'weighings',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'net_weight_kg',w.net_weight_kg,'actual_birds',w.actual_birds,'crates',w.crates,'received',i.weighing_id IS NOT NULL) ORDER BY w.id),'[]'::jsonb) FROM persist06_cloud_ops.reception_weighings w LEFT JOIN persist06_cloud_ops.reception_intakes i ON i.weighing_id=w.id WHERE w.ticket_id=t.id))
 INTO result FROM persist06_cloud_ops.reception_lots x JOIN persist06_cloud_ops.reception_contexts c ON c.lot_id=x.id JOIN persist06_cloud_ops.reception_tickets t ON t.id=c.ticket_id AND t.lot_id=x.id JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=c.bucket_id
 WHERE x.id=l AND x.scope='SYNTHETIC_QA' AND x.native_unit='JABAS' AND b.scope_id='SYNTHETIC_QA' AND b.zone='TEMPORAL' AND b.unit='JABAS' AND b.lot_ref=l::text AND b.product_ref=x.product_ref;
 IF result IS NULL THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 RETURN result;
END $$;

CREATE FUNCTION persist06_cloud_ops.route_snapshot(a uuid,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r uuid; result jsonb;
BEGIN
 IF a IS NULL OR k IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT(p?'route_id') OR p-'route_id'<>'{}'::jsonb THEN RAISE EXCEPTION 'P06C_BAD_REQUEST'; END IF;
 r:=(p->>'route_id')::uuid;
 IF NOT persist06_cloud_ops.route_allowed(a,r,'READ') THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 SELECT jsonb_build_object('ok',true,'operation','SNAPSHOT','request_key',k,'route_id',x.id,'version',x.version,
 'permissions',jsonb_build_object('arrive',persist06_cloud_ops.route_allowed(a,r,'ARRIVE'),'deliver',persist06_cloud_ops.route_allowed(a,r,'DELIVER'),'return',persist06_cloud_ops.route_allowed(a,r,'RETURN'),'handoff',persist06_cloud_ops.route_allowed(a,r,'HANDOFF'),'relocate',persist06_cloud_ops.route_allowed(a,r,'RELOCATE'),'accept',persist06_cloud_ops.route_allowed(a,r,'ACCEPT')),
 'stops',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'order_ref',s.order_ref,'customer_ref',s.customer_ref,'planned_sequence',s.planned_sequence,'actual_sequence',s.actual_sequence) ORDER BY s.planned_sequence),'[]'::jsonb) FROM persist06_cloud_ops.route_stops s WHERE s.route_id=r),
 'evidence',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'purpose',e.purpose) ORDER BY e.id),'[]'::jsonb) FROM persist06_cloud_ops.route_evidence e WHERE e.route_id=r AND e.fixture_only AND NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_events ev WHERE ev.evidence_id=e.id)),
 'lines',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',ln.id,'stop_id',s.id,'version',ln.version,'product_ref',b.product_ref,'loaded',rl.quantity,'available',rl.quantity+coalesce((SELECT sum(CASE WHEN ev.operation='RETURN' THEN ev.quantity WHEN ev.operation IN ('DELIVER','RELOCATE','HANDOFF') THEN -ev.quantity ELSE 0 END) FROM persist06_cloud_ops.route_events ev WHERE ev.line_id=ln.id),0),'delivery_key',(SELECT ev.request_key FROM persist06_cloud_ops.route_events ev WHERE ev.line_id=ln.id AND ev.operation='DELIVER'),'delivered',(SELECT coalesce(sum(ev.quantity),0) FROM persist06_cloud_ops.route_events ev WHERE ev.line_id=ln.id AND ev.operation='DELIVER'),'returned',(SELECT coalesce(sum(ev.quantity),0) FROM persist06_cloud_ops.route_events ev WHERE ev.line_id=ln.id AND ev.operation='RETURN')) ORDER BY ln.id),'[]'::jsonb)
 FROM persist06_cloud_ops.route_lines ln JOIN persist06_cloud_ops.route_stops s ON s.id=ln.stop_id JOIN persist06_cloud_ops.assignments aa ON aa.id=ln.assignment_id AND aa.load_id=x.load_id AND aa.reservation_id=ln.reservation_id AND aa.state='ACTIVE' JOIN persist06_cloud_inventory.inventory_reservations rr ON rr.id=ln.reservation_id AND rr.status='DEPARTED' JOIN persist06_cloud_inventory.inventory_reservation_lines rl ON rl.reservation_id=ln.reservation_id AND rl.demand_id=ln.demand_id AND rl.bucket_id=ln.bucket_id JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=ln.bucket_id JOIN persist06_cloud_inventory.inventory_demands d ON d.id=ln.demand_id AND d.external_order_id=s.order_ref WHERE s.route_id=r AND b.scope_id='SYNTHETIC_QA' AND b.unit='JABAS'))
 INTO result FROM persist06_cloud_ops.route_runs x JOIN persist06_cloud_ops.loads l ON l.id=x.load_id AND l.state='LOCKED' WHERE x.id=r;
 IF result IS NULL THEN RAISE EXCEPTION 'P06C_FORBIDDEN'; END IF;
 -- Project only recipients compatible with the visible source line and an
 -- already visited different customer. Do not disclose other routes or orders.
 result:=result||jsonb_build_object('recipients',(
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',rec.id,'line_id',ln.id,'stop_id',dest.id,'order_ref',dest.order_ref,'customer_ref',dest.customer_ref,'pending',target.pending_qty,'version',target.version,'source_revision',rec.source_revision) ORDER BY ln.id,rec.id),'[]'::jsonb)
 FROM jsonb_array_elements(result->'lines') visible
 JOIN persist06_cloud_ops.route_lines ln ON ln.id=(visible->>'id')::uuid
 JOIN persist06_cloud_ops.route_stops src ON src.id=ln.stop_id AND src.route_id=r
 JOIN persist06_cloud_inventory.inventory_demands source ON source.id=ln.demand_id
 JOIN persist06_cloud_ops.route_stops dest ON dest.route_id=r AND dest.customer_ref<>src.customer_ref AND dest.actual_sequence IS NOT NULL
 JOIN persist06_cloud_ops.route_recipients rec ON rec.stop_id=dest.id
 JOIN persist06_cloud_inventory.inventory_demands target ON target.id=rec.source_demand_id AND target.external_order_id=dest.order_ref
 WHERE persist06_cloud_ops.route_allowed(a,r,'RELOCATE') AND src.actual_sequence IS NOT NULL AND (visible->>'available')::bigint>0 AND target.pending_qty>0
 AND (target.product_ref,target.variant_ref,target.size_ref,target.sex,target.condition_ref,target.unit) IS NOT DISTINCT FROM (source.product_ref,source.variant_ref,source.size_ref,source.sex,source.condition_ref,source.unit)
 ),'handoffs',(
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'line_id',ln.id,'quantity',h.quantity,'accepted',h.accepted_key IS NOT NULL,
 'destination',CASE WHEN persist06_cloud_ops.route_allowed(a,r,'ACCEPT') AND h.accepted_key IS NULL AND b.id IS NOT NULL THEN jsonb_build_object('bucket_id',b.id,'location_ref',b.location_id,'version',b.version,'physical',b.physical_qty) ELSE NULL END) ORDER BY h.id),'[]'::jsonb)
 FROM jsonb_array_elements(result->'lines') visible
 JOIN persist06_cloud_ops.route_lines ln ON ln.id=(visible->>'id')::uuid
 JOIN persist06_cloud_ops.route_handoffs h ON h.line_id=ln.id
 JOIN persist06_cloud_inventory.inventory_buckets src ON src.id=ln.bucket_id
 LEFT JOIN persist06_cloud_ops.route_return_targets rt ON rt.line_id=ln.id
 LEFT JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=rt.destination_bucket_id AND b.zone='TEMPORAL' AND b.scope_id='SYNTHETIC_QA'
 AND (b.scope_id,b.lot_ref,b.product_ref,b.variant_ref,b.size_ref,b.sex,b.condition_ref,b.unit) IS NOT DISTINCT FROM (src.scope_id,src.lot_ref,src.product_ref,src.variant_ref,src.size_ref,src.sex,src.condition_ref,src.unit)
 ));
 RETURN result;
END $$;
CREATE FUNCTION persist06_cloud_gate.invoke(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb; principal uuid;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR session_user<>'aveliza_p06_cloud_ro'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR m NOT IN ('DISPATCH','RECEPTION','REPARTO') OR op NOT IN ('READ','SNAPSHOT')
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- Same lock order as P06; fresh grant checks and admission at invocation.
 -- This does not claim to serialize with Supabase Auth logout itself.
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.signing_key sk WHERE singleton;
 IF secret IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 expected:=extensions.hmac(convert_to('P06B-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT b.principal_id INTO principal FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.session_id=s AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active;
 IF principal IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- The real Auth/profile read privileges are deliberately not installed in this cut.
 -- A separate reviewed admission policy must grant only the necessary columns/rows.
 IF NOT EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()))
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 payload:=body::jsonb;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 IF op='READ' THEN
  IF payload<>'{}'::jsonb THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
  IF m='DISPATCH' THEN RETURN persist06_cloud_ops.receipt(principal,k);
  ELSIF m='RECEPTION' THEN RETURN persist06_cloud_ops.reception_receipt(principal,k);
  ELSE RETURN persist06_cloud_ops.route_receipt(principal,k); END IF;
 END IF;
 -- Snapshot functions require an exact context and current scoped READ grant.
 -- Mask mutation capabilities and evidence/destinations for the read-only profile.
 IF m='DISPATCH' THEN
  result:=persist06_cloud_ops.dispatch_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('can_assign',false,'can_cancel',false);
 ELSIF m='RECEPTION' THEN
  result:=persist06_cloud_ops.reception_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('permissions',jsonb_build_object('correct',false,'record',false,'close',false,'receive',false),'evidence','[]'::jsonb);
 ELSE
  result:=persist06_cloud_ops.route_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('permissions',jsonb_build_object('arrive',false,'deliver',false,'return',false,'handoff',false,'relocate',false,'accept',false),'recipients','[]'::jsonb,'evidence','[]'::jsonb,
   'handoffs',(SELECT coalesce(jsonb_agg(h||jsonb_build_object('destination',null) ORDER BY h->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'handoffs') h));
 END IF;
END $$;
REVOKE ALL ON FUNCTION persist06_cloud_inventory.private_manager(uuid),
 persist06_cloud_ops.allowed(uuid,uuid,text),
 persist06_cloud_ops.reception_allowed(uuid,uuid,text),
 persist06_cloud_ops.route_allowed(uuid,uuid,text),
 persist06_cloud_ops.receipt(uuid,uuid),
 persist06_cloud_ops.reception_receipt(uuid,uuid),
 persist06_cloud_ops.route_receipt(uuid,uuid),
 persist06_cloud_ops.dispatch_snapshot(uuid,jsonb,uuid),
 persist06_cloud_ops.reception_snapshot(uuid,jsonb,uuid),
 persist06_cloud_ops.route_snapshot(uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_ro;
GRANT EXECUTE ON FUNCTION persist06_cloud_inventory.private_manager(uuid),
 persist06_cloud_ops.allowed(uuid,uuid,text),
 persist06_cloud_ops.reception_allowed(uuid,uuid,text),
 persist06_cloud_ops.route_allowed(uuid,uuid,text),
 persist06_cloud_ops.receipt(uuid,uuid),
 persist06_cloud_ops.reception_receipt(uuid,uuid),
 persist06_cloud_ops.route_receipt(uuid,uuid),
 persist06_cloud_ops.dispatch_snapshot(uuid,jsonb,uuid),
 persist06_cloud_ops.reception_snapshot(uuid,jsonb,uuid),
 persist06_cloud_ops.route_snapshot(uuid,jsonb,uuid) TO aveliza_p06_cloud_reader;
REVOKE ALL ON FUNCTION persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text) TO aveliza_p06_cloud_ro;
GRANT CREATE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text) OWNER TO aveliza_p06_cloud_reader;
REVOKE CREATE ON SCHEMA persist06_cloud_gate FROM aveliza_p06_cloud_reader;
-- Explicitly no gateway membership of reader, no writes, no production Auth grant.

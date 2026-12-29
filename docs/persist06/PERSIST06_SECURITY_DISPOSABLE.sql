-- PERSIST-06B.1 review only. Restricted broker boundary, disposable PostgreSQL.
-- No real JWT, no login password, no hosted application or migration.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regclass('persist06_qa.route_events') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
CREATE ROLE persist06_executor NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE ROLE persist06_gateway NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE SCHEMA persist06_gate;
REVOKE ALL ON SCHEMA persist06_gate FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE persist06_gate.control(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE persist06_gate.signing_key(singleton boolean PRIMARY KEY CHECK(singleton),secret bytea NOT NULL CHECK(octet_length(secret)=32));
CREATE TABLE persist06_gate.sessions(
 id uuid PRIMARY KEY, actor uuid NOT NULL REFERENCES public.profiles(id),expires_at timestamptz NOT NULL,revoked_at timestamptz
);
-- These are test-only session witnesses. Hosted must check auth.sessions and JWT.
INSERT INTO persist06_gate.control VALUES(true,false,clock_timestamp());
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['control','signing_key','sessions'] LOOP
  EXECUTE format('ALTER TABLE persist06_gate.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE persist06_gate.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY executor_read ON persist06_gate.%I FOR SELECT TO persist06_executor USING (true)',t);
 END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_gate FROM PUBLIC,anon,authenticated,service_role,persist06_gateway;
GRANT USAGE ON SCHEMA persist06_gate TO persist06_executor,persist06_gateway;
GRANT SELECT ON persist06_gate.control,persist06_gate.signing_key,persist06_gate.sessions TO persist06_executor;
GRANT USAGE ON SCHEMA persist06_qa,t2,public,extensions TO persist06_executor;
GRANT SELECT(id,is_active,role) ON public.profiles TO persist06_executor;
GRANT SELECT ON t2.loads TO persist06_executor;
CREATE POLICY persist06_executor_read ON t2.loads FOR SELECT TO persist06_executor USING (true);
-- Explicit allowlist. Executor is not login-capable, not table owner, not a
-- superuser, and is not granted to gateway. No grant administration or DELETE.
-- Broad fixture policies apply ONLY in the disposable database and are not
-- tenant policies for hosted Supabase.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['loads','grants','demand_sources','assignments','receipts','audit','reception_lots','reception_grants','reception_products','reception_tickets','reception_evidence','reception_corrections','reception_weighings','reception_intakes','reception_receipts','reception_audit','route_runs','route_stops','route_lines','route_grants','route_evidence','route_recipients','route_events','route_handoffs'] LOOP
  EXECUTE format('GRANT SELECT ON persist06_qa.%I TO persist06_executor',t);
  EXECUTE format('CREATE POLICY executor_read ON persist06_qa.%I FOR SELECT TO persist06_executor USING (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['assignments','receipts','audit','reception_corrections','reception_weighings','reception_intakes','reception_receipts','reception_audit','route_events','route_handoffs'] LOOP
  EXECUTE format('GRANT INSERT ON persist06_qa.%I TO persist06_executor',t);
  EXECUTE format('CREATE POLICY executor_insert ON persist06_qa.%I FOR INSERT TO persist06_executor WITH CHECK (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['loads','assignments','reception_lots','reception_tickets','route_runs','route_stops','route_lines','route_handoffs'] LOOP
  EXECUTE format('GRANT UPDATE ON persist06_qa.%I TO persist06_executor',t);
  EXECUTE format('CREATE POLICY executor_update ON persist06_qa.%I FOR UPDATE TO persist06_executor USING (true) WITH CHECK (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['inventory_buckets','inventory_demands','inventory_arrivals','inventory_receipts','inventory_reservations','inventory_reservation_lines','inventory_returns','inventory_operation_receipts','inventory_audit_events'] LOOP
  EXECUTE format('GRANT SELECT ON t2.%I TO persist06_executor',t);
  EXECUTE format('CREATE POLICY persist06_executor_read ON t2.%I FOR SELECT TO persist06_executor USING (%s)',t,CASE WHEN t='inventory_buckets' THEN 'scope_id=''SYNTHETIC_QA''' ELSE 'true' END);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['inventory_receipts','inventory_reservations','inventory_reservation_lines','inventory_returns','inventory_operation_receipts','inventory_audit_events'] LOOP
  EXECUTE format('GRANT INSERT ON t2.%I TO persist06_executor',t);
  EXECUTE format('CREATE POLICY persist06_executor_insert ON t2.%I FOR INSERT TO persist06_executor WITH CHECK (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['inventory_buckets','inventory_demands','inventory_reservations','inventory_returns'] LOOP
  EXECUTE format('GRANT UPDATE ON t2.%I TO persist06_executor',t);
  EXECUTE format('CREATE POLICY persist06_executor_update ON t2.%I FOR UPDATE TO persist06_executor USING (%s) WITH CHECK (%s)',t,CASE WHEN t='inventory_buckets' THEN 'scope_id=''SYNTHETIC_QA''' ELSE 'true' END,CASE WHEN t='inventory_buckets' THEN 'scope_id=''SYNTHETIC_QA''' ELSE 'true' END);
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION t2.private_manager(uuid),t2.private_inventory_command(uuid,text,jsonb,uuid) TO persist06_executor;
GRANT EXECUTE ON FUNCTION extensions.digest(bytea,text),extensions.hmac(bytea,bytea,text) TO persist06_executor;
GRANT EXECUTE ON FUNCTION persist06_qa.allowed(uuid,uuid,text),persist06_qa.command(uuid,text,jsonb,uuid),persist06_qa.receipt(uuid,uuid),persist06_qa.reception_allowed(uuid,uuid,text),persist06_qa.reception_command(uuid,text,jsonb,uuid),persist06_qa.reception_receipt(uuid,uuid),persist06_qa.route_allowed(uuid,uuid,text),persist06_qa.route_command(uuid,text,jsonb,uuid),persist06_qa.route_receipt(uuid,uuid) TO persist06_executor;

-- SECURITY DEFINER is necessary for a command-only private boundary; never
-- use the postgres owner or bypass RLS. Signed session is a QA witness,
-- NOT authentication from Supabase. Only trusted server may sign.
CREATE FUNCTION persist06_gate.invoke(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR session_user<>'persist06_gateway' OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
 IF NOT ((m='DISPATCH' AND op IN ('ASSIGN','CANCEL','REASSIGN','READ','SNAPSHOT')) OR (m='RECEPTION' AND op IN ('CORRECT','RECORD','CLOSE','RECEIVE','READ','SNAPSHOT')) OR (m='REPARTO' AND op IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT','READ','SNAPSHOT'))) THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
 -- All operations/revocations in this harness serialize on the same lock.
 -- P06 permission engine lock first, then inventory lock. No reverse ordering.
 PERFORM pg_advisory_xact_lock(262,2206);
 PERFORM pg_advisory_xact_lock(262,2207);
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
 SELECT key.secret INTO secret FROM persist06_gate.signing_key key WHERE singleton;
 IF secret IS NULL THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
 expected:=extensions.hmac(convert_to('P06B-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR NOT EXISTS(SELECT 1 FROM persist06_gate.sessions ss JOIN public.profiles p ON p.id=ss.actor WHERE ss.id=s AND ss.actor=a AND ss.revoked_at IS NULL AND ss.expires_at>clock_timestamp() AND p.is_active) THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
 payload:=body::jsonb;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' OR payload ?| ARRAY['actor','actor_id','actor_profile_id','recorded_by','session_id','scope','scope_id'] THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
 IF op='SNAPSHOT' THEN
  IF m='RECEPTION' THEN RETURN persist06_qa.reception_snapshot(a,payload,k); ELSIF m='REPARTO' THEN RETURN persist06_qa.route_snapshot(a,payload,k); END IF;
  IF to_regprocedure('persist06_qa.dispatch_snapshot(uuid,jsonb,uuid)') IS NULL THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
  RETURN persist06_qa.dispatch_snapshot(a,payload,k);
 END IF;
 IF op='READ' THEN
  IF payload<>'{}'::jsonb THEN RAISE EXCEPTION 'P06B_DENIED'; END IF;
  IF m='DISPATCH' THEN result:=persist06_qa.receipt(a,k);
  ELSIF m='RECEPTION' THEN result:=persist06_qa.reception_receipt(a,k);
  ELSE result:=persist06_qa.route_receipt(a,k); END IF;
  RETURN result;
 END IF;
 IF m='DISPATCH' AND op='ASSIGN' AND to_regclass('persist06_qa.dispatch_offers') IS NOT NULL THEN
  IF jsonb_typeof(payload->'lines') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_to_recordset(payload->'lines') x(demand_id uuid,bucket_id uuid) WHERE NOT EXISTS(SELECT 1 FROM persist06_qa.dispatch_offers o WHERE o.load_id=(payload->>'load_id')::uuid AND o.demand_id=x.demand_id AND o.bucket_id=x.bucket_id)) THEN RAISE EXCEPTION 'P06C_OFFER_DENIED'; END IF;
 END IF;
 IF m='DISPATCH' THEN RETURN persist06_qa.command(a,op,payload,k);
 ELSIF m='RECEPTION' THEN
  IF to_regclass('persist06_qa.reception_contexts') IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM persist06_qa.reception_contexts c WHERE c.lot_id=(payload->>'lot_id')::uuid AND (op='CORRECT' OR c.ticket_id=(payload->>'ticket_id')::uuid) AND (op<>'RECORD' OR c.container_id=(payload->>'container_id')::uuid) AND (op<>'RECEIVE' OR (c.bucket_id=(payload->>'bucket_id')::uuid AND c.arrival_ref=payload->>'arrival_ref'))) THEN RAISE EXCEPTION 'P06C_CONTEXT_DENIED'; END IF;
  END IF;
  RETURN persist06_qa.reception_command(a,op,payload,k);
 ELSE
  -- The local C.2b gateway cannot accept arbitrary destination UUIDs.
  IF op='ACCEPT' AND to_regclass('persist06_qa.route_return_targets') IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM persist06_qa.route_return_targets rt WHERE rt.line_id=(payload->>'line_id')::uuid AND rt.destination_bucket_id=(payload->>'destination_bucket_id')::uuid) THEN RAISE EXCEPTION 'P06C_RETURN_TARGET_DENIED'; END IF;
  END IF;
  RETURN persist06_qa.route_command(a,op,payload,k);
 END IF;
END $$;
-- PostgreSQL requires the new owner to have CREATE on the schema for transfer.
GRANT CREATE ON SCHEMA persist06_gate TO persist06_executor;
ALTER FUNCTION persist06_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text) OWNER TO persist06_executor;
REVOKE CREATE ON SCHEMA persist06_gate FROM persist06_executor;
REVOKE ALL ON FUNCTION persist06_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist06_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text) TO persist06_gateway;
COMMIT;

-- C.3.3b: review-only, disposable PG17. Never execute on Supabase hosted.
-- Auth table is a fixture matching the observed id/user_id/not_after columns.
-- No hosted Auth DDL, no canonical T2 changes, no LOGIN or credentials.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regprocedure('persist06_qa.route_snapshot(uuid,jsonb,uuid)') IS NULL
 OR to_regnamespace('auth') IS NOT NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
REVOKE ALL ON SCHEMA auth FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON auth.sessions FROM PUBLIC,anon,authenticated,service_role;
CREATE ROLE persist06_hosted_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE ROLE persist06_hosted_gateway NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE SCHEMA persist06_hosted_review;
REVOKE ALL ON SCHEMA persist06_hosted_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE persist06_hosted_review.control(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE persist06_hosted_review.signing_key(singleton boolean PRIMARY KEY CHECK(singleton),secret bytea NOT NULL CHECK(octet_length(secret)=32));
-- Independent explicit QA admission; no automatic grant to a Supabase user.
CREATE TABLE persist06_hosted_review.admissions(actor uuid NOT NULL,session_id uuid NOT NULL,expires_at timestamptz NOT NULL,revoked_at timestamptz,PRIMARY KEY(actor,session_id));
INSERT INTO persist06_hosted_review.control VALUES(true,false,clock_timestamp());
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['control','signing_key','admissions'] LOOP
  EXECUTE format('ALTER TABLE persist06_hosted_review.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE persist06_hosted_review.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY reader_select ON persist06_hosted_review.%I FOR SELECT TO persist06_hosted_reader USING (true)',t);
 END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_hosted_review FROM PUBLIC,anon,authenticated,service_role,persist06_hosted_gateway;
GRANT USAGE ON SCHEMA persist06_hosted_review TO persist06_hosted_reader,persist06_hosted_gateway;
GRANT SELECT ON persist06_hosted_review.control,persist06_hosted_review.signing_key,persist06_hosted_review.admissions TO persist06_hosted_reader;
GRANT USAGE ON SCHEMA auth,public,t2,persist06_qa,extensions TO persist06_hosted_reader;
GRANT SELECT(id,user_id,not_after) ON auth.sessions TO persist06_hosted_reader;
GRANT SELECT(id,is_active,role) ON public.profiles TO persist06_hosted_reader;
GRANT SELECT(id,profile_id,status) ON public.drivers TO persist06_hosted_reader;
GRANT SELECT(driver_id,fleet_unit_id,start_date,end_date) ON public.driver_fleet_assignments TO persist06_hosted_reader;
-- Explicit fixture-only read grants; do not copy these policies to a hosted database.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['loads','grants','demand_sources','assignments','receipts','dispatch_offers','reception_lots','reception_grants','reception_products','reception_tickets','reception_evidence','reception_corrections','reception_weighings','reception_intakes','reception_receipts','reception_contexts','route_runs','route_stops','route_lines','route_grants','route_evidence','route_recipients','route_events','route_handoffs','route_return_targets'] LOOP
  EXECUTE format('GRANT SELECT ON persist06_qa.%I TO persist06_hosted_reader',t);
  EXECUTE format('CREATE POLICY hosted_reader_select ON persist06_qa.%I FOR SELECT TO persist06_hosted_reader USING(true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['loads','operational_duties','inventory_buckets','inventory_demands','inventory_reservations','inventory_reservation_lines'] LOOP
  EXECUTE format('GRANT SELECT ON t2.%I TO persist06_hosted_reader',t);
  EXECUTE format('CREATE POLICY hosted_reader_select ON t2.%I FOR SELECT TO persist06_hosted_reader USING(%s)',t,CASE WHEN t='inventory_buckets' THEN 'scope_id=''SYNTHETIC_QA''' ELSE 'true' END);
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION extensions.hmac(bytea,bytea,text),t2.private_manager(uuid) TO persist06_hosted_reader;
GRANT EXECUTE ON FUNCTION persist06_qa.allowed(uuid,uuid,text),persist06_qa.reception_allowed(uuid,uuid,text),persist06_qa.route_allowed(uuid,uuid,text),
 persist06_qa.dispatch_snapshot(uuid,jsonb,uuid),persist06_qa.reception_snapshot(uuid,jsonb,uuid),persist06_qa.route_snapshot(uuid,jsonb,uuid),
 persist06_qa.receipt(uuid,uuid),persist06_qa.reception_receipt(uuid,uuid),persist06_qa.route_receipt(uuid,uuid) TO persist06_hosted_reader;

CREATE FUNCTION persist06_hosted_review.invoke(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR session_user<>'persist06_hosted_gateway'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR m NOT IN ('DISPATCH','RECEPTION','REPARTO') OR op NOT IN ('READ','SNAPSHOT')
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- Same lock order as P06; fresh grant checks and admission at invocation.
 -- This does not claim to serialize with Supabase Auth logout itself.
 PERFORM pg_advisory_xact_lock(262,2206);
 PERFORM pg_advisory_xact_lock(262,2207);
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_hosted_review.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT sk.secret INTO secret FROM persist06_hosted_review.signing_key sk WHERE singleton;
 IF secret IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 expected:=extensions.hmac(convert_to('P06B-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR NOT EXISTS(
 SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id JOIN persist06_hosted_review.admissions ad ON ad.actor=p.id AND ad.session_id=ss.id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp())
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp()
 ) THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 payload:=body::jsonb;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 IF op='READ' THEN
  IF payload<>'{}'::jsonb THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
  IF m='DISPATCH' THEN RETURN persist06_qa.receipt(a,k);
  ELSIF m='RECEPTION' THEN RETURN persist06_qa.reception_receipt(a,k);
  ELSE RETURN persist06_qa.route_receipt(a,k); END IF;
 END IF;
 -- Snapshot functions require an exact context and current scoped READ grant.
 -- Mask mutation capabilities and evidence/destinations for the read-only profile.
 IF m='DISPATCH' THEN
  result:=persist06_qa.dispatch_snapshot(a,payload,k);
  RETURN result||jsonb_build_object('can_assign',false,'can_cancel',false);
 ELSIF m='RECEPTION' THEN
  result:=persist06_qa.reception_snapshot(a,payload,k);
  RETURN result||jsonb_build_object('permissions',jsonb_build_object('correct',false,'record',false,'close',false,'receive',false),'evidence','[]'::jsonb);
 ELSE
  result:=persist06_qa.route_snapshot(a,payload,k);
  RETURN result||jsonb_build_object('permissions',jsonb_build_object('arrive',false,'deliver',false,'return',false,'handoff',false,'relocate',false,'accept',false),'recipients','[]'::jsonb,'evidence','[]'::jsonb,
   'handoffs',(SELECT coalesce(jsonb_agg(h||jsonb_build_object('destination',null) ORDER BY h->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'handoffs') h));
 END IF;
END $$;
GRANT CREATE ON SCHEMA persist06_hosted_review TO persist06_hosted_reader;
ALTER FUNCTION persist06_hosted_review.invoke(uuid,uuid,text,text,uuid,text,bigint,text) OWNER TO persist06_hosted_reader;
REVOKE CREATE ON SCHEMA persist06_hosted_review FROM persist06_hosted_reader;
REVOKE ALL ON FUNCTION persist06_hosted_review.invoke(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role,persist06_gateway;
GRANT EXECUTE ON FUNCTION persist06_hosted_review.invoke(uuid,uuid,text,text,uuid,text,bigint,text) TO persist06_hosted_gateway;
COMMIT;

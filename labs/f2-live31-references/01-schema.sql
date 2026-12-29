-- Isolated synthetic fixture: not a production migration or an authorization API.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_refs_f31_qa([0-9]+)?$' OR current_setting('port')='58474' THEN RAISE EXCEPTION 'isolated F31 references database required'; END IF;
END $$;
CREATE SCHEMA f31_refs;
REVOKE ALL ON SCHEMA f31_refs FROM PUBLIC;
CREATE TABLE f31_refs.order_zone (day date NOT NULL,order_id text NOT NULL,zone_id text NOT NULL,PRIMARY KEY(day,order_id));
CREATE TABLE f31_refs.scope (actor uuid NOT NULL,day date NOT NULL,kind text NOT NULL CHECK(kind IN ('zone','order','truck')),object_id text NOT NULL,expires_at timestamptz NOT NULL,revoked_at timestamptz,PRIMARY KEY(actor,day,kind,object_id));

CREATE FUNCTION f31_refs.validate(p_actor uuid,p_day date,p_snapshot jsonb) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a jsonb; row_value jsonb; k text; sid text; seq_scope text; key_value text; pos numeric; ids text[]; positions text[];
BEGIN
 IF p_actor IS NULL OR p_day IS NULL OR jsonb_typeof(p_snapshot)<>'object' OR p_snapshot->>'day' IS DISTINCT FROM p_day::text OR jsonb_typeof(p_snapshot->'assignments') IS DISTINCT FROM 'array' OR jsonb_typeof(p_snapshot->'sequences') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid input' USING ERRCODE='22023'; END IF;
 ids:=ARRAY[]::text[];
 FOR a IN SELECT * FROM jsonb_array_elements(p_snapshot->'assignments') LOOP
  IF jsonb_typeof(a)<>'object' OR coalesce(a->>'id','')='' OR coalesce(a->>'zoneId','')='' OR coalesce(a->>'orderId','')='' OR coalesce(a->>'truckId','')='' OR a->>'id'=ANY(ids) THEN RAISE EXCEPTION 'invalid assignment' USING ERRCODE='22023'; END IF;
  ids:=array_append(ids,a->>'id');
  IF NOT EXISTS(SELECT 1 FROM f31_refs.order_zone z WHERE z.day=p_day AND z.order_id=a->>'orderId' AND z.zone_id=a->>'zoneId') OR EXISTS(
    SELECT 1 FROM (VALUES ('zone',a->>'zoneId'),('order',a->>'orderId'),('truck',a->>'truckId')) need(kind,object_id)
    WHERE NOT EXISTS(SELECT 1 FROM f31_refs.scope s WHERE s.actor=p_actor AND s.day=p_day AND s.kind=need.kind AND s.object_id=need.object_id AND s.revoked_at IS NULL AND s.expires_at>statement_timestamp())
  ) THEN RAISE EXCEPTION 'reference denied' USING ERRCODE='42501'; END IF;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['zones','trucks','orders'] LOOP
  IF jsonb_typeof(p_snapshot->'sequences'->k) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid sequence' USING ERRCODE='22023'; END IF;
  ids:=ARRAY[]::text[]; positions:=ARRAY[]::text[];
  FOR row_value IN SELECT * FROM jsonb_array_elements(p_snapshot->'sequences'->k) LOOP
   sid:=CASE k WHEN 'zones' THEN row_value->>'zoneId' WHEN 'trucks' THEN row_value->>'truckId' ELSE row_value->>'orderId' END;
   seq_scope:=CASE WHEN k='orders' THEN row_value->>'truckId' ELSE 'global' END;
   IF jsonb_typeof(row_value)<>'object' OR coalesce(sid,'')='' OR coalesce(seq_scope,'')='' OR jsonb_typeof(row_value->'position') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid sequence row' USING ERRCODE='22023'; END IF;
   pos:=(row_value->>'position')::numeric;
   IF pos<1 OR pos<>trunc(pos) OR pos>9007199254740991 THEN RAISE EXCEPTION 'invalid position' USING ERRCODE='22023'; END IF;
   key_value:=jsonb_build_array(seq_scope,sid)::text;
   IF key_value=ANY(ids) OR jsonb_build_array(seq_scope,pos)::text=ANY(positions) THEN RAISE EXCEPTION 'duplicate sequence' USING ERRCODE='22023'; END IF;
   ids:=array_append(ids,key_value); positions:=array_append(positions,jsonb_build_array(seq_scope,pos)::text);
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_snapshot->'assignments') t WHERE
     CASE k WHEN 'zones' THEN t->>'zoneId'=sid WHEN 'trucks' THEN t->>'truckId'=sid ELSE t->>'orderId'=sid AND t->>'truckId'=seq_scope END
   ) THEN RAISE EXCEPTION 'sequence reference denied' USING ERRCODE='42501'; END IF;
  END LOOP;
 END LOOP;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA f31_refs FROM PUBLIC;
COMMIT;

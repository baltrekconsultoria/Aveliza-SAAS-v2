\set ON_ERROR_STOP on
SELECT set_config('f31.day',:'day',false), set_config('f31.case',:'case',false);
DO $$ DECLARE d date:=current_setting('f31.day')::date; c text:=current_setting('f31.case'); n integer; rev integer; BEGIN
 SELECT revision INTO STRICT rev FROM f30_lab.days WHERE day=d;
 SELECT count(*) INTO n FROM f30_lab.history WHERE day=d;
 IF c IN ('revoke_second','source_second','capacity_second') THEN
  IF rev<>1 OR n<>1 OR (SELECT count(*) FROM f30_lab.audit WHERE day=d)<>1 OR (SELECT count(*) FROM f30_lab.receipts WHERE day=d)<>1 THEN RAISE EXCEPTION 'winning writer not preserved'; END IF;
  IF (SELECT snapshot#>>'{distributions,0,sourceRevision}' FROM f30_lab.history WHERE day=d AND revision=1)<>'v1' THEN RAISE EXCEPTION 'historic snapshot changed'; END IF;
 ELSE
  IF c NOT IN ('source_first','capacity_first') OR rev<>0 OR n<>0 OR EXISTS(SELECT 1 FROM f30_lab.audit WHERE day=d) OR EXISTS(SELECT 1 FROM f30_lab.receipts WHERE day=d) THEN RAISE EXCEPTION 'rejected writer changed state or unknown case'; END IF;
 END IF;
 IF c='revoke_second' AND NOT EXISTS(SELECT 1 FROM f30_lab.scopes WHERE day=d AND kind='resource' AND revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'revocation absent'; END IF;
 IF c IN ('source_first','source_second') AND (SELECT source_revision FROM f30_lab.demand WHERE day=d AND id='d')<>'v2' THEN RAISE EXCEPTION 'source change absent'; END IF;
 IF c IN ('capacity_first','capacity_second') AND (SELECT planned FROM f30_lab.resource WHERE day=d AND id='r')<>10 THEN RAISE EXCEPTION 'capacity change absent'; END IF;
END $$;
SELECT CASE WHEN :'case'='capacity_second' THEN 'F31_GAP: admin capacity reduction left historical planned allocation above capacity; no reconciliation guard' ELSE 'F31_STATE_ASSERTIONS_PASS' END;

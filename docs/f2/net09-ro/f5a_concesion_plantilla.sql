-- F5A: PLANTILLA, no ejecutar sin D2 y aprobación de cada concesión.
-- El operador asigna :profile_id, :route_id, :purchase_order_id y :expires_at
-- mediante canal privado interactivo; no colocar valores reales en Git ni logs.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('net09.f5a_profile', :'profile_id', true) AS p,
       set_config('net09.f5a_route', :'route_id', true) AS r,
       set_config('net09.f5a_order', :'purchase_order_id', true) AS o,
       set_config('net09.f5a_expiry', :'expires_at', true) AS e \gset f5a_
DO $grant$
DECLARE p uuid:=current_setting('net09.f5a_profile')::uuid; r uuid:=current_setting('net09.f5a_route')::uuid; o uuid:=current_setting('net09.f5a_order')::uuid; e timestamptz:=current_setting('net09.f5a_expiry')::timestamptz;
BEGIN
 IF current_user<>'postgres' OR e IS NULL OR NOT isfinite(e) OR e<=statement_timestamp() THEN RAISE EXCEPTION 'NET09_GRANT_PRECONDITION'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p AND role::text='net09_viewer' AND is_active) THEN RAISE EXCEPTION 'NET09_GRANT_PROFILE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.routes WHERE id=r AND purchase_order_id=o) THEN RAISE EXCEPTION 'NET09_GRANT_ROUTE_ORDER'; END IF;
 IF EXISTS(SELECT 1 FROM net09_t1_private.route_grants WHERE profile_id=p AND route_id=r) THEN RAISE EXCEPTION 'NET09_GRANT_ALREADY_EXISTS'; END IF;
 INSERT INTO net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,expires_at) VALUES(p,r,o,e);
END $grant$;
COMMIT;

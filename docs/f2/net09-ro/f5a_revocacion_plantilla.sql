-- F5A: PLANTILLA, no ejecutar sin D2 y aprobación de revocación.
-- El operador asigna :profile_id y :route_id mediante canal privado interactivo.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('net09.f5a_profile', :'profile_id', true) AS p,
       set_config('net09.f5a_route', :'route_id', true) AS r \gset f5a_
DO $revoke$
DECLARE p uuid:=current_setting('net09.f5a_profile')::uuid; r uuid:=current_setting('net09.f5a_route')::uuid; n integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'NET09_REVOKE_PRECONDITION'; END IF;
 UPDATE net09_t1_private.route_grants SET revoked_at=clock_timestamp() WHERE profile_id=p AND route_id=r AND revoked_at IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'NET09_REVOKE_NOT_ONE'; END IF;
END $revoke$;
COMMIT;

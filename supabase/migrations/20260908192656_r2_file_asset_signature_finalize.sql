-- =============================================================================
-- Migration: r2_file_asset_signature_finalize
--
-- CHECKPOINT 2A de la integracion R2 para evidencia de kilometraje y
-- combustible: contrato SQL para que un futuro r2-upload-finalize v2 pueda
-- persistir de forma segura failure_reason='content_signature_mismatch'
-- cuando verifique los magic bytes del archivo y determine que el contenido
-- real no corresponde al mime_type declarado.
--
-- Este checkpoint es EXCLUSIVAMENTE el contrato SQL de finalize. NO se
-- implementa todavia la verificacion de magic bytes en ninguna Edge
-- Function (eso sigue en r2-upload-finalize v1, sin cambios), no se toca
-- r2-access, frontend, CORS, ni se hace deploy/db push.
--
-- Migraciones previas (20260907120000, 20260908183604) NO se editan.
--
-- ROLLOUT: file_asset_finalize_internal(uuid, uuid, bigint, text, text)
-- (5 args, p_etag con default null) es la firma productiva usada HOY por
-- r2-upload-finalize v1 ya desplegada. NO se elimina ni se rompe -- se
-- convierte en un wrapper delgado que delega en el nuevo overload de 6
-- args pasando p_content_signature_valid=true, preservando EXACTAMENTE su
-- comportamiento actual (v1 todavia no verifica magic bytes). El nuevo
-- overload de 6 args es la unica implementacion autoritativa; toda la
-- logica de autorizacion/clasificacion/concurrencia vive ahi una sola vez.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. file_asset_finalize_internal -- NUEVO OVERLOAD de 6 argumentos
--    (agrega p_content_signature_valid boolean, SIN default para forzar que
--    todo caller nuevo decida explicitamente). Implementacion autoritativa
--    nueva: misma autorizacion/defensa en profundidad/concurrencia que la
--    firma de 5 args desplegada, mas la clasificacion content_signature_
--    mismatch en la posicion de prioridad mas baja.
-- -----------------------------------------------------------------------------
create function public.file_asset_finalize_internal(
  p_actor_user_id           uuid,
  p_file_id                 uuid,
  p_actual_size_bytes       bigint,
  p_content_type_observed   text,
  p_etag                    text,
  p_content_signature_valid boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_active      boolean;
  v_row            public.file_assets%rowtype;
  v_authorization  text;
  v_failure_reason text := null;
  v_new_status     text;
  v_updated_id     uuid;
begin
  -- Mismo bloqueo FOR SHARE que la firma desplegada, misma razon:
  -- serializar contra admin_set_user_role/admin_set_user_active. No se
  -- hardcodea ningun rol -- la autorizacion real la decide
  -- file_asset_entity_authorized mas abajo, segun el entity_type de la fila.
  select p.is_active
    into v_is_active
    from public.profiles p
   where p.id = p_actor_user_id
   for share;

  if not found or not coalesce(v_is_active, false) then
    raise exception 'file_asset_actor_not_authorized' using errcode = '42501';
  end if;

  select * into v_row from public.file_assets where id = p_file_id;
  if not found then
    raise exception 'file_asset_not_found' using errcode = 'P0002';
  end if;

  -- Defensa en profundidad especifica de mileage_fuel_log: la fila debe
  -- pertenecer al mismo uploader. No sustituye la reautorizacion de abajo,
  -- que vuelve a comprobar ownership del log de forma independiente.
  if v_row.entity_type = 'mileage_fuel_log' and v_row.uploaded_by is distinct from p_actor_user_id then
    raise exception 'file_asset_finalize_not_authorized: forbidden'
      using errcode = '42501';
  end if;

  -- Vuelve a verificar autorizacion de entidad con datos frescos -- no se
  -- confia en que el Edge Function ya llamo file_asset_can_finalize.
  v_authorization := public.file_asset_entity_authorized(p_actor_user_id, v_row.entity_type, v_row.entity_id, 'finalize');
  if v_authorization <> 'allowed' then
    raise exception 'file_asset_finalize_not_authorized: %', v_authorization
      using errcode = '42501';
  end if;

  -- p_actual_size_bytes SI se valida con excepcion: un Content-Length
  -- ausente/inparseable debe haber sido filtrado por la Edge Function antes
  -- de siquiera llamar a esta RPC.
  if p_actual_size_bytes is null or p_actual_size_bytes < 0 then
    raise exception 'file_asset_actual_size_bytes_invalid' using errcode = '22023';
  end if;

  -- p_content_signature_valid NULL es un bug de integracion (el caller
  -- debe haber decidido explicitamente true/false antes de invocar esta
  -- RPC) -- excepcion, no una clasificacion normal. FALSE significa
  -- especificamente "el objeto existe, se leyo correctamente via R2, y sus
  -- magic bytes NO corresponden al mime_type esperado" -- un mismatch
  -- durable real. Un fallo de red/R2/Range GET nunca debe llegar aqui como
  -- FALSE -- ese caso se resuelve en la Edge Function dejando la fila
  -- pending y retornando retryable, sin invocar esta RPC.
  if p_content_signature_valid is null then
    raise exception 'file_asset_content_signature_valid_required' using errcode = '22023';
  end if;

  -- Clasificacion durable, orden de prioridad EXACTO: si el objeto ya
  -- viola una regla mas primaria (tamano, content-type), esa clasificacion
  -- se conserva -- content_signature_mismatch nunca se evalua por encima
  -- de size_exceeds_limit/size_mismatch/content_type_mismatch.
  if p_actual_size_bytes > 10485760 then
    v_failure_reason := 'size_exceeds_limit';
  elsif p_actual_size_bytes <> v_row.declared_size_bytes then
    v_failure_reason := 'size_mismatch';
  elsif p_content_type_observed is distinct from v_row.mime_type then
    v_failure_reason := 'content_type_mismatch';
  elsif p_content_signature_valid = false then
    v_failure_reason := 'content_signature_mismatch';
  else
    v_failure_reason := null;
  end if;

  v_new_status := case when v_failure_reason is null then 'ready' else 'failed' end;

  -- Guarda de concurrencia real: si otra ejecucion ya resolvio esta fila,
  -- WHERE status = 'pending' no matchea ninguna fila y v_updated_id queda
  -- null -- se levanta excepcion explicita P0001, nunca un no-op
  -- silencioso. NO se captura unique_violation (23505) aqui a proposito:
  -- si este UPDATE hacia status='ready' choca con el UNIQUE PARTIAL INDEX
  -- file_assets_mileage_fuel_ready_purpose_key (dos evidencias READY del
  -- mismo purpose), 23505 se deja propagar sin manejar -- sera la futura
  -- Edge Function v2 la que lo traduzca a HTTP 409 evidence_already_exists,
  -- sin confundirlo con el P0001 already_resolved de arriba.
  update public.file_assets
     set status = v_new_status,
         size_bytes = p_actual_size_bytes,
         etag = p_etag,
         failure_reason = v_failure_reason,
         finalized_at = now()
   where id = p_file_id
     and status = 'pending'
  returning id into v_updated_id;

  if v_updated_id is null then
    raise exception 'file_asset_already_resolved' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'id', v_updated_id,
    'status', v_new_status,
    'failure_reason', v_failure_reason,
    'size_bytes', p_actual_size_bytes
  );
end;
$$;

alter function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text, boolean) owner to postgres;

comment on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text, boolean) is
  'Implementacion autoritativa unica de finalize, internal-only, service_role. Usada por r2-upload-finalize v2 (todavia no escrito), que debera verificar magic bytes ANTES de invocar esta RPC y pasar p_content_signature_valid explicitamente (sin default, para forzar una decision consciente en cada caller nuevo). p_content_signature_valid=false representa un mismatch durable REAL observado tras leer el objeto correctamente -- nunca un error de conectividad/timeout/Range GET (esos casos dejan la fila pending sin invocar esta RPC). Autorizacion: profile activo (FOR SHARE), delegada siempre a file_asset_entity_authorized(...,''finalize'') con datos frescos; para mileage_fuel_log exige ademas uploaded_by = p_actor_user_id como defensa en profundidad. Clasificacion en orden de prioridad fijo: size_exceeds_limit > size_mismatch > content_type_mismatch > content_signature_mismatch > ready -- una regla mas primaria nunca es sobrescrita por la de firma. Concurrencia: UPDATE condicionado a status=''pending'', sin filas afectadas -> P0001 file_asset_already_resolved; una violacion 23505 del UNIQUE PARTIAL INDEX file_assets_mileage_fuel_ready_purpose_key al pasar a ready NO se captura aqui -- se deja propagar para que la Edge Function v2 la traduzca a HTTP 409 evidence_already_exists, sin confundirla con P0001.';

revoke execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text, boolean)
  to service_role;

-- -----------------------------------------------------------------------------
-- 2. file_asset_finalize_internal -- firma LEGACY de 5 argumentos.
--    CREATE OR REPLACE sobre la firma publica EXISTENTE (sin cambiar tipos
--    ni el default de p_etag) para convertirla en un wrapper delgado que
--    delega en el overload nuevo de 6 args con
--    p_content_signature_valid=true. Preserva EXACTAMENTE el comportamiento
--    de r2-upload-finalize v1 (que todavia no verifica magic bytes): se
--    comporta identico a como se comportaba antes de este checkpoint. No
--    duplica ninguna logica -- una sola implementacion autoritativa.
-- -----------------------------------------------------------------------------
create or replace function public.file_asset_finalize_internal(
  p_actor_user_id         uuid,
  p_file_id               uuid,
  p_actual_size_bytes     bigint,
  p_content_type_observed text,
  p_etag                  text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.file_asset_finalize_internal(
    p_actor_user_id,
    p_file_id,
    p_actual_size_bytes,
    p_content_type_observed,
    p_etag,
    true
  );
end;
$$;

alter function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text) owner to postgres;

comment on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text) is
  'Wrapper legacy de compatibilidad, internal-only, service_role -- usado por r2-upload-finalize v1 ya desplegada, que todavia no verifica magic bytes. Delega integramente en el overload nuevo de 6 args pasando p_content_signature_valid=true, preservando EXACTAMENTE el comportamiento previo a este checkpoint (nunca puede clasificar content_signature_mismatch). No contiene logica propia de autorizacion/clasificacion/concurrencia -- toda esa logica vive una unica vez en el overload de 6 args.';

revoke execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text)
  to service_role;

commit;

-- =============================================================================
-- End of migration.
-- =============================================================================

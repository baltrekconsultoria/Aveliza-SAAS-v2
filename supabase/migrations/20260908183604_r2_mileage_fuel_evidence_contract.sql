-- =============================================================================
-- Migration: r2_mileage_fuel_evidence_contract
--
-- CHECKPOINT 1A (CONTRATO SQL) de la integracion R2 para evidencia de
-- kilometraje y combustible. Extiende public.file_assets (fundacion de
-- 20260907120000_file_assets_foundation.sql, admin-only/entity_type=farm)
-- para admitir un segundo entity_type: 'mileage_fuel_log', con dos purpose
-- posibles por registro de public.vehicle_mileage_fuel_logs:
--   - odometer      Foto del odometro.
--   - fuel_receipt  Foto/boleta del galonaje o abastecimiento.
--
-- Este checkpoint es EXCLUSIVAMENTE el contrato SQL. NO se tocan Edge
-- Functions, frontend, CORS, Hostinger, Supabase Storage, ni se hace deploy.
-- 20260907120000_file_assets_foundation.sql no se edita.
--
-- LEGACY: vehicle_mileage_fuel_logs.odometer_photo_bucket/odometer_photo_path
-- (bucket 'mileage-fuel-evidence' de 20260819100000) NO se tocan ni se
-- migran aqui. Conviven como compatibilidad hasta que el flujo R2 este
-- validado. Este checkpoint NO agrega fuel_receipt_path/fuel_receipt_bucket
-- ni ninguna URL de R2 a vehicle_mileage_fuel_logs -- la relacion es
-- exclusivamente file_assets.entity_type='mileage_fuel_log' +
-- file_assets.entity_id=<vehicle_mileage_fuel_logs.id> +
-- file_assets.purpose=<odometer|fuel_receipt>.
--
-- ROLLOUT: r2-upload-init v1 (ya desplegado) sigue usando la firma
-- productiva existente de 6 argumentos de
-- file_asset_create_pending_internal -- NO se elimina ni se toca. Se agrega
-- un NUEVO overload de 7 argumentos (con p_purpose, sin default) que sera
-- consumido por r2-upload-init v2, todavia no escrito.
--
-- AUTORIZACION nueva para mileage_fuel_log (ver
-- file_asset_entity_authorized mas abajo):
--   - upload / finalize: solo Driver activo, dueno del log
--     (vehicle_mileage_fuel_logs.created_by_profile_id = actor Y
--     drivers.profile_id del driver referenciado = actor).
--   - view: administrator activo, o Driver activo dueno del log.
--   El administrador NO puede subir/finalizar evidencia de kilometraje en
--   este checkpoint -- solo audita/visualiza.
--
-- Semantica de entity_type='farm' preservada EXACTAMENTE.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. purpose + entity_type ampliado + pairing check.
--    El registro de smoke test existente (entity_type='farm') queda con
--    purpose NULL por default de columna -- ya satisface el nuevo pairing
--    check sin backfill.
-- -----------------------------------------------------------------------------
alter table public.file_assets
  add column purpose text;

comment on column public.file_assets.purpose is
  'NULL para entity_type=farm. Para entity_type=mileage_fuel_log: odometer | fuel_receipt. Ver file_assets_purpose_pairing_check.';

alter table public.file_assets
  drop constraint file_assets_entity_type_check;

alter table public.file_assets
  add constraint file_assets_entity_type_check
    check (entity_type in ('farm', 'mileage_fuel_log'));

alter table public.file_assets
  add constraint file_assets_purpose_pairing_check
    check (
      (entity_type = 'farm' and purpose is null)
      or (
        entity_type = 'mileage_fuel_log'
        and purpose is not null
        and purpose in ('odometer', 'fuel_receipt')
      )
    );

-- -----------------------------------------------------------------------------
-- 2. Maximo una evidencia READY por (entity_type, entity_id, purpose) para
--    mileage_fuel_log. UNIQUE PARTIAL INDEX, no una UNIQUE global -- filas
--    pending/failed pueden coexistir y reintentar libremente; r2-reconcile
--    resolvera huerfanos pending mas adelante. Esta es la garantia final
--    frente a races, independiente del pre-check controlado en
--    file_asset_create_pending_internal (seccion 7).
-- -----------------------------------------------------------------------------
create unique index file_assets_mileage_fuel_ready_purpose_key
  on public.file_assets (entity_type, entity_id, purpose)
  where entity_type = 'mileage_fuel_log' and status = 'ready';

comment on index public.file_assets_mileage_fuel_ready_purpose_key is
  'Maximo 1 fila status=ready por (entity_id, purpose) dentro de entity_type=mileage_fuel_log -- es decir, maximo 1 odometer READY y maximo 1 fuel_receipt READY por vehicle_mileage_fuel_logs.id. No restringe pending/failed.';

-- -----------------------------------------------------------------------------
-- 3. failure_reason: agrega content_signature_mismatch (verificacion de
--    magic bytes en el finalize, NO implementada todavia en este checkpoint
--    -- solo se amplia el vocabulario del CHECK para el checkpoint que la
--    active habilitar uploads de Driver).
-- -----------------------------------------------------------------------------
alter table public.file_assets
  drop constraint file_assets_failure_reason_check;

alter table public.file_assets
  add constraint file_assets_failure_reason_check
    check (
      failure_reason is null
      or failure_reason in (
        'size_mismatch',
        'size_exceeds_limit',
        'content_type_mismatch',
        'content_signature_mismatch'
      )
    );

-- -----------------------------------------------------------------------------
-- 4. file_asset_entity_authorized -- CREATE OR REPLACE sobre la firma
--    existente. Semantica de entity_type='farm' preservada EXACTAMENTE
--    (mismo orden de chequeos, mismo resultado para cada caso). Se agrega
--    entity_type='mileage_fuel_log'.
-- -----------------------------------------------------------------------------
create or replace function public.file_asset_entity_authorized(
  p_actor_user_id uuid,
  p_entity_type   text,
  p_entity_id     uuid,
  p_action        text
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_ok     boolean;
  v_actor_active boolean;
  v_actor_role   public.app_role;
begin
  -- Identico al incremento anterior: p_action invalido/null es un bug de
  -- llamada interno, nunca un input externo -- excepcion, no status.
  if p_action is null
     or p_action not in ('upload', 'view', 'finalize') then
    raise exception 'file_asset_entity_authorized_invalid_action: %', p_action
      using errcode = '22023';
  end if;

  -- p_entity_type SI puede llegar indirectamente desde el navegador, asi que
  -- un valor invalido es un resultado normal. "is distinct from" es
  -- null-safe (a diferencia de <>), igual que el incremento anterior.
  if p_entity_type is distinct from 'farm'
     and p_entity_type is distinct from 'mileage_fuel_log' then
    return 'invalid_entity_type';
  end if;

  -- ---------------------------------------------------------------------
  -- farm: identico byte-a-byte al comportamiento del incremento anterior.
  -- ---------------------------------------------------------------------
  if p_entity_type = 'farm' then
    select (p.is_active and p.role = 'administrator'::public.app_role)
      into v_actor_ok
      from public.profiles p
     where p.id = p_actor_user_id;

    if not coalesce(v_actor_ok, false) then
      return 'forbidden';
    end if;

    if not exists (select 1 from public.farms f where f.id = p_entity_id) then
      return 'entity_not_found';
    end if;

    return 'allowed';
  end if;

  -- ---------------------------------------------------------------------
  -- mileage_fuel_log: nuevo en este checkpoint. El profile del actor se
  -- carga PRIMERO -- vehicle_mileage_fuel_logs no se toca en absoluto para
  -- un actor sin profile activo y rol valido, para no filtrar existencia
  -- de logs a traves de ese camino.
  -- ---------------------------------------------------------------------
  select p.is_active, p.role
    into v_actor_active, v_actor_role
    from public.profiles p
   where p.id = p_actor_user_id;

  if not coalesce(v_actor_active, false)
     or v_actor_role is null
     or v_actor_role not in ('administrator'::public.app_role, 'driver'::public.app_role) then
    return 'forbidden';
  end if;

  -- Administrator: solo audita/visualiza en este checkpoint. upload/
  -- finalize son forbidden SIN siquiera consultar el log -- no hay razon de
  -- negocio para revelar su existencia a una accion que jamas se permite
  -- al administrator sobre mileage_fuel_log.
  if v_actor_role = 'administrator'::public.app_role then
    if p_action <> 'view' then
      return 'forbidden';
    end if;

    if not exists (select 1 from public.vehicle_mileage_fuel_logs l where l.id = p_entity_id) then
      return 'entity_not_found';
    end if;

    return 'allowed';
  end if;

  -- Driver: una UNICA consulta que combina existencia + ownership
  -- (created_by_profile_id de la cabecera Y profile_id del driver
  -- referenciado por driver_id, ambos = actor) para upload/view/finalize
  -- por igual. Un log inexistente y un log ajeno son DELIBERADAMENTE
  -- indistinguibles aqui -- ambos retornan forbidden, sin una segunda
  -- consulta que revele cual de los dos casos ocurrio (cierra el
  -- existence oracle / IDOR vs UUIDs ajenos). entity_not_found para
  -- mileage_fuel_log solo lo puede recibir un administrator en
  -- action=view -- nunca un Driver.
  if exists (
    select 1
      from public.vehicle_mileage_fuel_logs l
      join public.drivers d on d.id = l.driver_id
     where l.id = p_entity_id
       and l.created_by_profile_id = p_actor_user_id
       and d.profile_id = p_actor_user_id
  ) then
    return 'allowed';
  end if;

  return 'forbidden';
end;
$$;

alter function public.file_asset_entity_authorized(uuid, text, uuid, text) owner to postgres;

comment on function public.file_asset_entity_authorized(uuid, text, uuid, text) is
  'Internal-only. Retorna allowed | forbidden | entity_not_found | invalid_entity_type. entity_type=farm: solo administrator activo, farm debe existir (semantica identica al incremento 1). entity_type=mileage_fuel_log: el profile del actor se carga antes de tocar vehicle_mileage_fuel_logs; profile inexistente/inactivo/rol invalido -> forbidden sin consultar el log. Administrator activo: upload/finalize -> forbidden sin consultar el log; view -> entity_not_found si el log no existe, allowed si existe. Driver activo: upload/view/finalize requieren, en una unica consulta, que el log exista Y created_by_profile_id = actor Y el profile_id del driver referenciado (driver_id) = actor -- un log inexistente y uno ajeno son indistinguibles para Driver (fail-closed: foreign OR nonexistent -> forbidden, nunca entity_not_found), para cerrar el existence oracle. p_action invalido lanza excepcion 22023. No otorgada a nadie -- solo invocable desde otras funciones SECURITY DEFINER propiedad de postgres.';

revoke execute on function public.file_asset_entity_authorized(uuid, text, uuid, text)
  from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. file_asset_can_upload / file_asset_can_view -- firmas y cuerpos sin
--    cambios (ya delegan genericamente en file_asset_entity_authorized).
--    Solo se actualiza el comentario para reflejar farm + mileage_fuel_log.
-- -----------------------------------------------------------------------------
comment on function public.file_asset_can_upload(text, uuid) is
  'Invocado por r2-upload-init via el cliente caller (anon key + JWT). Resuelve auth.uid() internamente -- el navegador nunca suministra un actor_user_id. Cubre entity_type=farm (solo administrator activo) y entity_type=mileage_fuel_log (solo Driver activo dueno del log). Retorna allowed | forbidden | entity_not_found | invalid_entity_type.';

comment on function public.file_asset_can_view(text, uuid) is
  'Usado por la policy RLS file_assets_select_scoped para decidir si un usuario no-admin, no-uploader puede ver una fila status=ready de una entidad dada. Resuelve auth.uid() internamente. Cubre entity_type=farm (administrator activo) y entity_type=mileage_fuel_log (administrator activo, o Driver activo dueno del log).';

-- -----------------------------------------------------------------------------
-- 6. file_asset_can_finalize -- CREATE OR REPLACE sobre la firma existente.
--    Generalizada sin romper farm: primero valida profile activo y rol en
--    (administrator, driver); para driver exige ademas que la fila
--    pertenezca al mismo uploader ANTES de delegar, sin revelar detalles si
--    no es asi; delega la decision final a file_asset_entity_authorized, que
--    vuelve a comprobar ownership del log de forma independiente.
-- -----------------------------------------------------------------------------
create or replace function public.file_asset_can_finalize(
  p_file_id uuid
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := auth.uid();
  v_is_active   boolean;
  v_role        public.app_role;
  v_entity_type text;
  v_entity_id   uuid;
begin
  select p.is_active, p.role
    into v_is_active, v_role
    from public.profiles p
   where p.id = v_actor;

  -- role NULL-safe: profiles.role es nullable. "not in (...)" es
  -- null-unsafe (v_role NOT IN (...) evalua a NULL, nunca a TRUE, cuando
  -- v_role es NULL), por lo que "v_role is null or" es obligatorio aqui --
  -- de lo contrario un profile activo con role NULL pasaria este chequeo
  -- sin ser ni administrator ni driver.
  if not found
     or not coalesce(v_is_active, false)
     or v_role is null
     or v_role not in ('administrator'::public.app_role, 'driver'::public.app_role) then
    return 'forbidden';
  end if;

  if v_role = 'administrator'::public.app_role then
    -- Administrator (farm): comportamiento preservado -- consulta la fila
    -- por id, inexistente -> entity_not_found, y delega directo.
    select fa.entity_type, fa.entity_id
      into v_entity_type, v_entity_id
      from public.file_assets fa
     where fa.id = p_file_id;

    if not found then
      return 'entity_not_found';
    end if;

    return public.file_asset_entity_authorized(v_actor, v_entity_type, v_entity_id, 'finalize');
  end if;

  -- Driver: UNICA consulta condicionada por id Y uploaded_by a la vez. Un
  -- file_id inexistente y un file_id ajeno son DELIBERADAMENTE
  -- indistinguibles aqui -- ambos retornan forbidden, sin una segunda
  -- consulta que revele cual de los dos casos ocurrio (cierra el
  -- existence oracle / IDOR vs UUIDs ajenos). Si la fila existe y es suya,
  -- se delega a file_asset_entity_authorized, que vuelve a validar
  -- ownership del mileage log de forma independiente -- nunca se confia
  -- solo en uploaded_by.
  select fa.entity_type, fa.entity_id
    into v_entity_type, v_entity_id
    from public.file_assets fa
   where fa.id = p_file_id
     and fa.uploaded_by = v_actor;

  if not found then
    return 'forbidden';
  end if;

  return public.file_asset_entity_authorized(v_actor, v_entity_type, v_entity_id, 'finalize');
end;
$$;

alter function public.file_asset_can_finalize(uuid) owner to postgres;

comment on function public.file_asset_can_finalize(uuid) is
  'Reautoriza la accion finalize contra el rol ACTUAL de auth.uid(). Cierra el caso admin/driver-demoted: un actor cuyo rol/estado cambio despues del init recibe forbidden aqui. Comprueba profile activo + rol en (administrator, driver) ANTES de tocar file_assets -- null-safe: role NULL tambien es forbidden. Administrator (farm): consulta por id; inexistente -> entity_not_found; delega directo. Driver: consulta condicionada por id Y uploaded_by = auth.uid() en una unica query -- un file_id inexistente y uno ajeno son indistinguibles (fail-closed: foreign OR nonexistent -> forbidden, nunca entity_not_found), para cerrar el existence oracle. La decision final siempre la toma file_asset_entity_authorized, que vuelve a comprobar ownership de forma independiente -- nunca confia solo en uploaded_by.';

revoke execute on function public.file_asset_can_finalize(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_can_finalize(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. file_asset_create_pending_internal -- NUEVO OVERLOAD de 7 argumentos
--    (agrega p_purpose, SIN default para evitar resolucion ambigua del
--    RPC). La firma productiva existente de 6 argumentos, usada por
--    r2-upload-init v1 ya desplegado, NO se toca ni se elimina. Este
--    overload sera usado por r2-upload-init v2 (todavia no escrito).
-- -----------------------------------------------------------------------------
create function public.file_asset_create_pending_internal(
  p_actor_user_id       uuid,
  p_entity_type         text,
  p_entity_id           uuid,
  p_purpose             text,
  p_mime_type           text,
  p_declared_size_bytes bigint,
  p_original_filename   text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_active     boolean;
  v_authorization text;
  v_extension     text;
  v_id            uuid := gen_random_uuid();
  v_object_key    text;
  v_expires_at    timestamptz := now() + interval '300 seconds';
begin
  -- Bloquea el profile del actor ANTES de decidir nada de forma
  -- autoritativa, igual que la firma vieja. NO se hardcodea role =
  -- administrator aqui -- la autorizacion final (incluido el chequeo de rol
  -- correcto por entity_type) la decide file_asset_entity_authorized.
  select p.is_active
    into v_is_active
    from public.profiles p
   where p.id = p_actor_user_id
   for share;

  if not found or not coalesce(v_is_active, false) then
    raise exception 'file_asset_actor_not_authorized' using errcode = '42501';
  end if;

  -- Defensa en profundidad: revalida el pairing entity_type/purpose antes
  -- de cualquier trabajo de autorizacion/existencia, con un errcode
  -- controlado (22023) mapeable a 400 -- aunque el CHECK de la tabla ya lo
  -- garantiza en el INSERT final.
  if p_entity_type = 'farm' then
    if p_purpose is not null then
      raise exception 'file_asset_purpose_not_allowed_for_entity_type' using errcode = '22023';
    end if;
  elsif p_entity_type = 'mileage_fuel_log' then
    if p_purpose is null or p_purpose not in ('odometer', 'fuel_receipt') then
      raise exception 'file_asset_purpose_invalid_for_entity_type' using errcode = '22023';
    end if;
  else
    raise exception 'file_asset_entity_type_not_allowed' using errcode = '22023';
  end if;

  v_authorization := public.file_asset_entity_authorized(p_actor_user_id, p_entity_type, p_entity_id, 'upload');
  if v_authorization <> 'allowed' then
    raise exception 'file_asset_upload_not_authorized: %', v_authorization
      using errcode = '42501';
  end if;

  -- Defensa en profundidad: revalida mime_type/declared_size_bytes/
  -- original_filename aunque el Edge Function ya los haya validado.
  if p_mime_type = 'image/jpeg' then
    v_extension := 'jpg';
  elsif p_mime_type = 'image/png' then
    v_extension := 'png';
  elsif p_mime_type = 'image/webp' then
    v_extension := 'webp';
  else
    raise exception 'file_asset_mime_type_not_allowed' using errcode = '22023';
  end if;

  if p_declared_size_bytes is null or p_declared_size_bytes <= 0 or p_declared_size_bytes > 10485760 then
    raise exception 'file_asset_declared_size_out_of_range' using errcode = '22023';
  end if;

  if p_original_filename is not null and (
       char_length(p_original_filename) > 255
       or p_original_filename ~ '[[:cntrl:]]'
     ) then
    raise exception 'file_asset_original_filename_invalid' using errcode = '22023';
  end if;

  -- mileage_fuel_log: rechazo controlado si YA existe una fila READY para
  -- este mismo (entity_type, entity_id, purpose), para no iniciar una
  -- subida inutil. errcode 23505 aqui significa especificamente
  -- evidence_already_exists dentro de esta RPC -- no una colision cruda de
  -- unique-key sobre esta tabla (object_key/pkey). El UNIQUE PARTIAL INDEX
  -- file_assets_mileage_fuel_ready_purpose_key sigue siendo la garantia
  -- final frente a races; este es solo un pre-check amigable para el caso
  -- no concurrente, mapeable por la futura Edge Function a HTTP 409.
  if p_entity_type = 'mileage_fuel_log' and exists (
       select 1
         from public.file_assets fa
        where fa.entity_type = 'mileage_fuel_log'
          and fa.entity_id = p_entity_id
          and fa.purpose = p_purpose
          and fa.status = 'ready'
     ) then
    raise exception 'file_asset_evidence_already_exists' using errcode = '23505';
  end if;

  v_object_key := 'assets/' || v_id::text || '/' || gen_random_uuid()::text || '.' || v_extension;

  insert into public.file_assets (
    id, storage_provider, storage_bucket, object_key, original_filename,
    mime_type, declared_size_bytes, entity_type, entity_id, purpose, uploaded_by,
    status, upload_expires_at
  ) values (
    v_id, 'r2', 'aveliza-files', v_object_key, p_original_filename,
    p_mime_type, p_declared_size_bytes, p_entity_type, p_entity_id, p_purpose, p_actor_user_id,
    'pending', v_expires_at
  );

  return jsonb_build_object(
    'id', v_id,
    'object_key', v_object_key,
    'upload_expires_at', v_expires_at
  );
end;
$$;

alter function public.file_asset_create_pending_internal(uuid, text, uuid, text, text, bigint, text) owner to postgres;

comment on function public.file_asset_create_pending_internal(uuid, text, uuid, text, text, bigint, text) is
  'NUEVO overload (7 args, p_purpose SIN default para no ambiguar la resolucion del RPC junto con la firma vieja de 6 args) para r2-upload-init v2 (todavia no escrito). Internal-only, service_role. No hardcodea role -- delega el chequeo de rol correcto por entity_type/purpose a file_asset_entity_authorized. Para mileage_fuel_log, rechaza con errcode 23505 (evidence_already_exists) si ya existe una fila READY del mismo (entity_id, purpose) -- el UNIQUE PARTIAL INDEX file_assets_mileage_fuel_ready_purpose_key es la garantia final frente a races. La firma productiva vieja de 6 args, usada por r2-upload-init v1 ya desplegado, sigue intacta y sin ampliar su ACL.';

revoke execute on function public.file_asset_create_pending_internal(uuid, text, uuid, text, text, bigint, text)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_create_pending_internal(uuid, text, uuid, text, text, bigint, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- 8. file_asset_finalize_internal -- CREATE OR REPLACE sobre la firma
--    existente. Elimina el supuesto interno "role debe ser administrator";
--    la autorizacion real la decide file_asset_entity_authorized. Para
--    mileage_fuel_log agrega la defensa en profundidad
--    uploaded_by = p_actor_user_id, ADEMAS de (no en lugar de) la
--    reautorizacion de ownership que file_asset_entity_authorized vuelve a
--    hacer de forma independiente. Comportamiento farm preservado.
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
declare
  v_is_active      boolean;
  v_row            public.file_assets%rowtype;
  v_authorization  text;
  v_failure_reason text := null;
  v_new_status     text;
  v_updated_id     uuid;
begin
  -- Mismo bloqueo FOR SHARE que antes, misma razon: serializar contra
  -- admin_set_user_role/admin_set_user_active. Ya NO se exige
  -- role = administrator aqui -- eso lo decide file_asset_entity_authorized
  -- mas abajo, segun el entity_type de la fila.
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

  -- Clasificacion sin cambios respecto al incremento anterior. NO se
  -- implementa todavia verificacion de magic bytes aqui -- eso ocurrira en
  -- la Edge Function, antes de invocar esta RPC, en un checkpoint futuro.
  if p_actual_size_bytes > 10485760 then
    v_failure_reason := 'size_exceeds_limit';
  elsif p_actual_size_bytes <> v_row.declared_size_bytes then
    v_failure_reason := 'size_mismatch';
  elsif p_content_type_observed is distinct from v_row.mime_type then
    v_failure_reason := 'content_type_mismatch';
  else
    v_failure_reason := null;
  end if;

  v_new_status := case when v_failure_reason is null then 'ready' else 'failed' end;

  -- Guarda de concurrencia real: si otra ejecucion ya resolvio esta fila,
  -- WHERE status = 'pending' no matchea ninguna fila y v_updated_id queda
  -- null -- se levanta excepcion explicita, nunca un no-op silencioso. El
  -- UNIQUE PARTIAL INDEX de READY (seccion 2) es la ultima garantia de que
  -- dos evidencias del mismo purpose no puedan quedar READY simultaneamente.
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

alter function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text) owner to postgres;

comment on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text) is
  'Internal-only, service_role, invocada por r2-upload-finalize unicamente cuando ya hubo un HEAD=200 real de R2 en la misma invocacion. Ya no hardcodea role=administrator -- exige profile activo y delega la autorizacion real a file_asset_entity_authorized (farm: administrator activo; mileage_fuel_log: Driver activo dueno del log -- el administrador nunca puede finalizar evidencia de kilometraje en este checkpoint). Para mileage_fuel_log exige ademas, como defensa en profundidad, que la fila pertenezca al mismo uploaded_by = p_actor_user_id. Clasificacion size_exceeds_limit/size_mismatch/content_type_mismatch sin cambios; magic-byte verification (content_signature_mismatch) todavia no implementada aqui. El UNIQUE PARTIAL INDEX de READY es la garantia final de unicidad por purpose.';

revoke execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- 9. RLS -- file_assets_select_scoped NO se recrea: ya cubre
--    entity_type=mileage_fuel_log correctamente porque delega enteramente en
--    file_asset_can_view(entity_type, entity_id), generalizada en este
--    checkpoint (seccion 4/5). Documentado via comment on policy, sin DDL
--    estructural.
-- -----------------------------------------------------------------------------
comment on policy file_assets_select_scoped on public.file_assets is
  'Sin cambios estructurales para este checkpoint (R2 mileage/fuel evidence). Sigue siendo suficiente para entity_type=mileage_fuel_log porque delega enteramente en file_asset_can_view(entity_type, entity_id) -> file_asset_entity_authorized, generalizada aqui: admin activo lee todo via is_admin(); el propio uploader sigue leyendo sus filas pending/failed via uploaded_by = auth.uid(); las filas ready solo se exponen cuando file_asset_can_view(...) = allowed (admin activo, o Driver activo dueno del log). No se crea una policy adicional.';

commit;

-- =============================================================================
-- End of migration.
-- =============================================================================

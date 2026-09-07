-- =============================================================================
-- Migration: file_assets_foundation
--
-- Fase 2, incremento 1 de la integracion Cloudflare R2 (admin-only,
-- entity_type=farm). Fundacion aprobada tras revision iterativa V1-V5.1.
-- Ver docs/R2_INTEGRATION.md para el estado real y la hoja de ruta completa
-- de las fases siguientes (subida no-admin, visualizacion, descarga,
-- eliminacion, reconciliacion).
--
-- Scope: tabla file_assets, su RLS, y 6 funciones:
--   file_asset_entity_authorized       (internal-only)
--   file_asset_can_upload              (authenticated wrapper)
--   file_asset_can_view                (authenticated wrapper)
--   file_asset_can_finalize            (authenticated wrapper)
--   file_asset_create_pending_internal (service_role only)
--   file_asset_finalize_internal       (service_role only)
--
-- Restricciones deliberadas de este incremento (no descuidos):
--   - entity_type limitado a 'farm' unicamente.
--   - mime_type limitado a image/jpeg, image/png, image/webp.
--   - Sin delete, sin valor 'deleted' de status, sin deleted_at/deleted_by
--     (se agregan en una migracion posterior, junto con la RPC de delete).
--   - Sin FK en entity_id ni uploaded_by (identity-snapshot pattern, mismo
--     precedente que public.profile_access_audit.profile_id/actor_user_id):
--     entity_id se valida por existencia dentro de las funciones que
--     escriben esta tabla, y queda congelado desde el momento del insert
--     (ninguna funcion de este incremento vuelve a modificarlo).
--   - No se migra farm-reference-media ni mileage-fuel-evidence en este
--     checkpoint.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------
create table public.file_assets (
  id                   uuid        not null default gen_random_uuid(),
  storage_provider     text        not null default 'r2',
  storage_bucket       text        not null default 'aveliza-files',
  object_key           text        not null,
  original_filename    text,
  mime_type            text        not null,
  declared_size_bytes  bigint      not null,
  size_bytes           bigint,
  entity_type          text        not null,
  entity_id            uuid        not null,
  uploaded_by          uuid        not null,
  status               text        not null default 'pending',
  failure_reason       text,
  etag                 text,
  upload_expires_at    timestamptz not null,
  created_at           timestamptz not null default now(),
  finalized_at         timestamptz,

  constraint file_assets_pkey primary key (id),

  constraint file_assets_object_key_key unique (object_key),

  constraint file_assets_storage_provider_check
    check (storage_provider = 'r2'),

  constraint file_assets_storage_bucket_check
    check (storage_bucket = 'aveliza-files'),

  -- assets/<uuid canonico lowercase>/<uuid canonico lowercase>.<ext>
  -- Generado exclusivamente por file_asset_create_pending_internal, nunca
  -- por el cliente. gen_random_uuid() de Postgres siempre produce el
  -- formato canonico en minusculas que exige este regex.
  constraint file_assets_object_key_format_check
    check (
      object_key ~ '^assets/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    ),

  -- Defensa adicional: no basta con confiar en que
  -- file_asset_create_pending_internal genere la key correctamente hoy.
  -- El primer segmento UUID de object_key debe ser exactamente el id de
  -- esta misma fila.
  constraint file_assets_object_key_matches_id_check
    check (split_part(object_key, '/', 2) = id::text),

  -- Defensa adicional: la extension de object_key debe corresponder al
  -- mime_type declarado de la fila (jpg<->jpeg, png<->png, webp<->webp).
  constraint file_assets_object_key_extension_matches_mime_check
    check (
      (mime_type = 'image/jpeg' and object_key like '%.jpg')
      or (mime_type = 'image/png' and object_key like '%.png')
      or (mime_type = 'image/webp' and object_key like '%.webp')
    ),

  constraint file_assets_mime_type_check
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),

  -- declared_size_bytes: lo aceptado en INIT. Este SI tiene techo duro.
  constraint file_assets_declared_size_bytes_check
    check (
      declared_size_bytes > 0
      and declared_size_bytes <= 10485760
    ),

  -- size_bytes: lo REAL observado via HEAD en finalize. SIN techo superior
  -- a proposito -- debe poder persistir 0 y tambien valores > 10485760,
  -- para que un archivo real de 15 MB pueda registrarse como
  -- status='failed', failure_reason='size_exceeds_limit', size_bytes=15728640.
  constraint file_assets_size_bytes_check
    check (
      size_bytes is null
      or size_bytes >= 0
    ),

  -- pending -> size_bytes IS NULL ; ready/failed -> size_bytes IS NOT NULL
  constraint file_assets_size_bytes_pairing_check
    check (
      (status = 'pending') = (size_bytes is null)
    ),

  constraint file_assets_entity_type_check
    check (entity_type in ('farm')),

  constraint file_assets_status_check
    check (status in ('pending', 'ready', 'failed')),

  constraint file_assets_failure_reason_check
    check (
      failure_reason is null
      or failure_reason in ('size_mismatch', 'size_exceeds_limit', 'content_type_mismatch')
    ),

  -- failed <-> failure_reason IS NOT NULL (pending/ready -> NULL)
  constraint file_assets_failure_reason_pairing_check
    check (
      (status = 'failed') = (failure_reason is not null)
    ),

  -- pending <-> finalized_at IS NULL
  constraint file_assets_finalized_at_pairing_check
    check (
      (status = 'pending') = (finalized_at is null)
    ),

  constraint file_assets_upload_expires_after_created_check
    check (upload_expires_at > created_at),

  constraint file_assets_original_filename_check
    check (
      original_filename is null
      or (
        char_length(original_filename) <= 255
        and original_filename !~ '[[:cntrl:]]'
      )
    )
);

alter table public.file_assets owner to postgres;

comment on table public.file_assets is
  'Fase 2 incremento 1 (admin-only, entity_type=farm). Metadata de archivos en Cloudflare R2 (bucket privado aveliza-files). El archivo en si nunca vive aqui, solo object_key/mime_type/tamanos/estado. Sin FK en entity_id/uploaded_by: identity/reference snapshots validados exclusivamente por las funciones SECURITY DEFINER que escriben esta tabla, nunca por constraint declarativo -- mismo precedente que public.profile_access_audit.';

comment on column public.file_assets.declared_size_bytes is
  'Tamano aceptado durante init, nunca confiado en finalize. Techo duro de 10 MB.';

comment on column public.file_assets.size_bytes is
  'Tamano REAL observado via HEAD a R2 durante finalize. Puede ser 0 y puede exceder 10485760 -- ambos casos son datos legitimos de un objeto que existe pero viola una regla durable (failure_reason), nunca se trunca ni se rechaza como entrada invalida.';

comment on column public.file_assets.object_key is
  'assets/<uuid>/<uuid>.<ext> generado enteramente server-side dentro de file_asset_create_pending_internal. Nunca deriva del filename del cliente. Es la key FINAL desde init (sin staging, sin CopyObject) -- la garantia write-once la da el PUT firmado con If-None-Match: * validado empiricamente contra R2.';

comment on column public.file_assets.upload_expires_at is
  'Momento en que file_asset_create_pending_internal calculo now() + 300 segundos, en el mismo instante en que inserto la fila -- es decir, ANTES de que la Edge Function llegue a firmar la URL real. Es un timestamp de auditoria/reconciliacion, no el mecanismo real de expiracion: ese vive en el X-Amz-Expires firmado por R2/aws4fetch, calculado despues, con una magnitud de desfase no garantizada (depende de latencia de red y del propio runtime). NO es una security boundary -- la expiracion real la impone la firma SigV4, verificada por R2 mismo, ajena a Postgres. Ver docs/R2_INTEGRATION.md.';

-- -----------------------------------------------------------------------------
-- 2. Indexes
-- -----------------------------------------------------------------------------
create index file_assets_entity_idx
  on public.file_assets (entity_type, entity_id);

create index file_assets_entity_ready_idx
  on public.file_assets (entity_type, entity_id)
  where status = 'ready';

create index file_assets_uploaded_by_idx
  on public.file_assets (uploaded_by);

-- upload_expires_at, no created_at: es el campo que una futura
-- reconciliacion usara para encontrar candidatos a pending vencido. El
-- timestamp por si solo NO basta para terminalizar nada (no es una security
-- boundary, ver el comentario de la columna arriba y docs/R2_INTEGRATION.md)
-- -- una reconciliacion real debera ademas hacer HEAD a R2 y aplicar un
-- margen de tolerancia conservador antes de decidir cualquier cosa.
create index file_assets_pending_expires_idx
  on public.file_assets (upload_expires_at)
  where status = 'pending';

-- -----------------------------------------------------------------------------
-- 3. file_asset_entity_authorized -- nucleo interno, actor explicito.
--    Internal-only: revocado de TODOS los roles, sin grant posterior. Solo
--    invocable desde otras funciones SECURITY DEFINER propiedad de postgres
--    (mismo patron que public.farm_reference_summary).
-- -----------------------------------------------------------------------------
create function public.file_asset_entity_authorized(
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
  v_actor_ok boolean;
begin
  -- p_action nunca llega desde el navegador: los wrappers expuestos siempre
  -- pasan un literal fijo ('upload'/'view'/'finalize'). Un valor distinto
  -- (incluido NULL) aqui es un bug de programacion interno, no un input
  -- externo -- se levanta excepcion en vez de devolver un status "normal".
  -- "p_action not in (lista)" por si solo es null-unsafe: si p_action es
  -- NULL, esa comparacion evalua a NULL (no a TRUE), e IF trata NULL como
  -- false, dejando pasar un NULL sin excepcion -- de ahi el "is null or".
  if p_action is null
     or p_action not in ('upload', 'view', 'finalize') then
    raise exception 'file_asset_entity_authorized_invalid_action: %', p_action
      using errcode = '22023';
  end if;

  -- entity_type SI puede llegar indirectamente desde el navegador (via el
  -- body de init), asi que un valor invalido es un resultado normal, no
  -- una excepcion. "<> 'farm'" tambien es null-unsafe (NULL <> 'farm' es
  -- NULL, no TRUE), lo que dejaria pasar p_entity_type=NULL hacia el
  -- chequeo de actor y potencialmente devolver 'allowed' -- "is distinct
  -- from" es la comparacion null-safe correcta aqui.
  if p_entity_type is distinct from 'farm' then
    return 'invalid_entity_type';
  end if;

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
end;
$$;

alter function public.file_asset_entity_authorized(uuid, text, uuid, text) owner to postgres;

comment on function public.file_asset_entity_authorized(uuid, text, uuid, text) is
  'Internal-only. Retorna allowed | forbidden | entity_not_found | invalid_entity_type. Incremento 1: solo entity_type=farm, solo administrator activo, farm debe existir. p_action invalido (no upload/view/finalize) es un bug de llamada y lanza excepcion 22023 en vez de retornar un status. No otorgada a nadie -- solo invocable desde otras funciones SECURITY DEFINER propiedad de postgres.';

revoke execute on function public.file_asset_entity_authorized(uuid, text, uuid, text)
  from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. file_asset_can_upload -- wrapper expuesto a authenticated, auth.uid()
--    interno, nunca acepta un actor explicito del cliente.
-- -----------------------------------------------------------------------------
create function public.file_asset_can_upload(
  p_entity_type text,
  p_entity_id   uuid
) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.file_asset_entity_authorized(auth.uid(), p_entity_type, p_entity_id, 'upload');
$$;

alter function public.file_asset_can_upload(text, uuid) owner to postgres;

comment on function public.file_asset_can_upload(text, uuid) is
  'Invocado por r2-upload-init via el cliente caller (anon key + JWT). Resuelve auth.uid() internamente -- el navegador nunca suministra un actor_user_id. Retorna allowed | forbidden | entity_not_found | invalid_entity_type.';

revoke execute on function public.file_asset_can_upload(text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_can_upload(text, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. file_asset_can_view -- mismo patron, accion 'view'. Usado tambien
--    directamente dentro de la RLS de file_assets (seccion 9).
-- -----------------------------------------------------------------------------
create function public.file_asset_can_view(
  p_entity_type text,
  p_entity_id   uuid
) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.file_asset_entity_authorized(auth.uid(), p_entity_type, p_entity_id, 'view');
$$;

alter function public.file_asset_can_view(text, uuid) owner to postgres;

comment on function public.file_asset_can_view(text, uuid) is
  'Usado por la policy RLS file_assets_select_scoped para decidir si un usuario no-admin, no-uploader puede ver una fila status=ready de una entidad dada. Resuelve auth.uid() internamente.';

revoke execute on function public.file_asset_can_view(text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_can_view(text, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. file_asset_can_finalize -- reautorizacion ACTUAL para la accion de
--    finalize. IMPORTANTE: comprueba que el caller sea active administrator
--    ANTES de tocar public.file_assets, para nunca revelar si p_file_id
--    existe a un caller no-admin.
-- -----------------------------------------------------------------------------
create function public.file_asset_can_finalize(
  p_file_id uuid
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := auth.uid();
  v_actor_ok    boolean;
  v_entity_type text;
  v_entity_id   uuid;
begin
  select (p.is_active and p.role = 'administrator'::public.app_role)
    into v_actor_ok
    from public.profiles p
   where p.id = v_actor;

  if not coalesce(v_actor_ok, false) then
    return 'forbidden';
  end if;

  select fa.entity_type, fa.entity_id
    into v_entity_type, v_entity_id
    from public.file_assets fa
   where fa.id = p_file_id;

  if not found then
    return 'entity_not_found';
  end if;

  return public.file_asset_entity_authorized(v_actor, v_entity_type, v_entity_id, 'finalize');
end;
$$;

alter function public.file_asset_can_finalize(uuid) owner to postgres;

comment on function public.file_asset_can_finalize(uuid) is
  'Reautoriza la accion finalize contra el rol ACTUAL de auth.uid(), sin depender de uploaded_by ni del rol que el actor tenia al hacer init. Cierra el caso admin-demoted: un actor cuyo rol cambio de administrator a otro despues del init recibe forbidden aqui, incluso siendo uploaded_by de la fila. Comprueba is_admin antes de tocar file_assets para no revelar existencia de p_file_id a un caller no-admin.';

revoke execute on function public.file_asset_can_finalize(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_can_finalize(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. file_asset_create_pending_internal -- mutacion real. Internal-only:
--    revocada de authenticated, otorgada solo a service_role. Nunca
--    alcanzable desde el navegador ni siquiera indirectamente.
-- -----------------------------------------------------------------------------
create function public.file_asset_create_pending_internal(
  p_actor_user_id       uuid,
  p_entity_type         text,
  p_entity_id           uuid,
  p_mime_type           text,
  p_declared_size_bytes bigint,
  p_original_filename   text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_active     boolean;
  v_role          public.app_role;
  v_authorization text;
  v_extension     text;
  v_id            uuid := gen_random_uuid();
  v_object_key    text;
  v_expires_at    timestamptz := now() + interval '300 seconds';
begin
  -- Bloquea el profile del actor ANTES de decidir nada de forma autoritativa.
  -- FOR SHARE serializa contra admin_set_user_role/admin_set_user_active,
  -- que toman FOR UPDATE sobre la misma fila -- cierra la ventana de carrera
  -- donde el rol cambiaria justo entre la verificacion y el INSERT.
  select p.is_active, p.role
    into v_is_active, v_role
    from public.profiles p
   where p.id = p_actor_user_id
   for share;

  if not found or not coalesce(v_is_active, false) or v_role <> 'administrator'::public.app_role then
    raise exception 'file_asset_actor_not_authorized' using errcode = '42501';
  end if;

  v_authorization := public.file_asset_entity_authorized(p_actor_user_id, p_entity_type, p_entity_id, 'upload');
  if v_authorization <> 'allowed' then
    raise exception 'file_asset_upload_not_authorized: %', v_authorization
      using errcode = '42501';
  end if;

  -- Defensa en profundidad: revalida mime_type/declared_size_bytes/
  -- original_filename aunque el Edge Function ya los haya validado. Un
  -- valor invalido aqui lanza excepcion ANTES del INSERT, para que el
  -- Edge Function reciba un error controlado y mapeable a 400, en vez de
  -- una violacion de CHECK constraint generica.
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

  v_object_key := 'assets/' || v_id::text || '/' || gen_random_uuid()::text || '.' || v_extension;

  insert into public.file_assets (
    id, storage_provider, storage_bucket, object_key, original_filename,
    mime_type, declared_size_bytes, entity_type, entity_id, uploaded_by,
    status, upload_expires_at
  ) values (
    v_id, 'r2', 'aveliza-files', v_object_key, p_original_filename,
    p_mime_type, p_declared_size_bytes, p_entity_type, p_entity_id, p_actor_user_id,
    'pending', v_expires_at
  );

  return jsonb_build_object(
    'id', v_id,
    'object_key', v_object_key,
    'upload_expires_at', v_expires_at
  );
end;
$$;

alter function public.file_asset_create_pending_internal(uuid, text, uuid, text, bigint, text) owner to postgres;

comment on function public.file_asset_create_pending_internal(uuid, text, uuid, text, bigint, text) is
  'Internal-only, invocada por r2-upload-init con el cliente service_role, DESPUES de que la Edge Function ya valido JWT + rol + autorizacion de entidad con el cliente caller real. Genera object_key/upload_expires_at server-side. p_actor_user_id llega explicito porque, invocada via service_role, auth.uid() no resuelve al usuario real.';

revoke execute on function public.file_asset_create_pending_internal(uuid, text, uuid, text, bigint, text)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_create_pending_internal(uuid, text, uuid, text, bigint, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- 8. file_asset_finalize_internal -- mutacion real. Internal-only. Solo se
--    invoca cuando la Edge Function ya obtuvo un HEAD=200 real contra R2 --
--    nunca para 404/timeout/5xx (esos casos ni siquiera llaman esta RPC).
-- -----------------------------------------------------------------------------
create function public.file_asset_finalize_internal(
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
  v_role           public.app_role;
  v_row            public.file_assets%rowtype;
  v_authorization  text;
  v_failure_reason text := null;
  v_new_status     text;
  v_updated_id     uuid;
begin
  -- Mismo bloqueo FOR SHARE que create_pending_internal, misma razon:
  -- serializar contra admin_set_user_role/admin_set_user_active.
  select p.is_active, p.role
    into v_is_active, v_role
    from public.profiles p
   where p.id = p_actor_user_id
   for share;

  if not found or not coalesce(v_is_active, false) or v_role <> 'administrator'::public.app_role then
    raise exception 'file_asset_actor_not_authorized' using errcode = '42501';
  end if;

  select * into v_row from public.file_assets where id = p_file_id;
  if not found then
    raise exception 'file_asset_not_found' using errcode = 'P0002';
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
  -- de siquiera llamar a esta RPC -- si llega null/negativo aqui es un bug
  -- de integracion, no una respuesta legitima de un HEAD=200.
  if p_actual_size_bytes is null or p_actual_size_bytes < 0 then
    raise exception 'file_asset_actual_size_bytes_invalid' using errcode = '22023';
  end if;

  -- p_content_type_observed NO se valida con excepcion: HEAD=200 ya
  -- confirma que el objeto existe, y un Content-Type ausente o vacio en la
  -- respuesta de R2 es un dato real observable, no un error de nuestra
  -- integracion. Se deja que la clasificacion de abajo lo resuelva como
  -- content_type_mismatch via "is distinct from" (null-safe: NULL is
  -- distinct from cualquier mime_type esperado siempre es TRUE).
  --
  -- Clasificacion exacta pedida: 0 bytes NUNCA es size_exceeds_limit (solo
  -- > 10485760 lo es). Como declared_size_bytes siempre es > 0, un objeto
  -- real de 0 bytes cae en size_mismatch, con size_bytes=0 persistido.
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
  -- null -- se levanta excepcion explicita, nunca un no-op silencioso.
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
  'Internal-only, invocada por r2-upload-finalize con el cliente service_role, unicamente cuando el Edge Function ya obtuvo un HEAD=200 real de R2 en la misma invocacion. p_actual_size_bytes/p_content_type_observed/p_etag nunca se confian si vienen de un body de request -- aqui llegan como observacion server-side ya verificada, no como parametro de una RPC alcanzable por el navegador.';

revoke execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.file_asset_finalize_internal(uuid, uuid, bigint, text, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- 9. Row Level Security -- despues de las funciones porque la policy
--    referencia file_asset_can_view, que debe existir ya.
-- -----------------------------------------------------------------------------
alter table public.file_assets enable row level security;

create policy file_assets_select_scoped
  on public.file_assets
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (
      (select public.is_admin())
      or (
        uploaded_by = (select auth.uid())
        and status in ('pending', 'failed')
      )
      or (
        status = 'ready'
        and public.file_asset_can_view(entity_type, entity_id) = 'allowed'
      )
    )
  );

-- Cero politicas INSERT/UPDATE/DELETE para ningun rol: toda escritura pasa
-- exclusivamente por file_asset_create_pending_internal /
-- file_asset_finalize_internal, que corren SECURITY DEFINER como postgres y
-- por lo tanto bypassan estos grants de tabla por completo.
revoke all on table public.file_assets
  from public, anon, authenticated, service_role;
grant select on table public.file_assets
  to authenticated;

commit;

-- =============================================================================
-- End of migration.
-- =============================================================================

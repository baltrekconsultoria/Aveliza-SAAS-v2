# Cloudflare R2 Integration

Ver también: [ARCHITECTURE.md](ARCHITECTURE.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [DEVELOPMENT_RULES.md](../DEVELOPMENT_RULES.md)

## Estado real (actualizado tras Fase 2, incremento 1)

Cloudflare R2 es una integración **nueva y paralela** a `supabase.storage`. No reemplaza nada todavía:
`farm-reference-media` y `mileage-fuel-evidence` (ver [`DEVELOPMENT_RULES.md §13`](../DEVELOPMENT_RULES.md)) siguen viviendo en Supabase Storage sin cambios — **no migrados en este checkpoint**.

Bucket R2 (`aveliza-files`) permanece privado (sin Public Access).

### Fase 1 — Fundación de conectividad (implementada y desplegada)

- `supabase/functions/_shared/r2Client.ts`: cliente S3-compatible firmado (`aws4fetch@1.0.20`) a partir de los secretos de Edge Functions (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_REGION`).
- `supabase/functions/r2-health/index.ts`: diagnóstico de conectividad (`HEAD` al bucket), JWT + rol `administrator` activo. **Desplegada, probada end-to-end contra `aveliza-files` (`{ ok: true, status: "connected" }`).**

### Fase 2, incremento 1 — `file_assets` write-once (admin-only, entity_type=farm)

**Estado: implementado, aplicado y desplegado. Validado end-to-end con un smoke test real (ver sección dedicada más abajo).**

- **Write-once validado empíricamente antes de implementar nada**: un `PUT` presignado con `Content-Type` + `If-None-Match: *` firmados dentro de la propia URL (`aws.signQuery: true`, `aws.allHeaders: true`) fue probado contra el bucket real `aveliza-files` — primer `PUT` exitoso (200), segundo `PUT` a la misma URL/key rechazado por R2 con `412 Precondition Failed`, `HEAD` posterior confirmó que el objeto seguía correspondiendo al primer archivo. Un control negativo (misma prueba sin `If-None-Match`) confirmó que, sin el header firmado, el segundo `PUT` sí reemplaza el objeto — aislando que el header firmado es la causa real del comportamiento write-once, no otra cosa. Con esto se descartó la alternativa de staging-key + `CopyObject`: la key final se genera desde `init`, sin paso intermedio.
- `supabase/migrations/20260907120000_file_assets_foundation.sql` — **aplicada remotamente al proyecto Supabase vinculado.** Tabla `public.file_assets` creada y verificada (metadata únicamente — el archivo real nunca vive en Postgres), su RLS, y 6 funciones, existentes y con ACL/RLS verificadas:
  - `file_asset_entity_authorized` — núcleo interno de autorización (internal-only, nunca otorgada a ningún rol).
  - `file_asset_can_upload` / `file_asset_can_view` / `file_asset_can_finalize` — wrappers expuestos a `authenticated`, resuelven `auth.uid()` internamente (el navegador nunca suministra un actor).
  - `file_asset_create_pending_internal` / `file_asset_finalize_internal` — mutación real, `internal-only` (revocadas de `PUBLIC, anon, authenticated`, otorgadas solo a `service_role`), invocadas exclusivamente por las Edge Functions **después** de que el cliente `caller` (anon key + JWT real) ya autorizó la operación.
- `supabase/functions/r2-upload-init/index.ts` — **desplegada (`ACTIVE`, version 1, `verify_jwt: true`).** Valida input, autoriza con el cliente `caller`, crea la fila `pending` vía RPC interna (`service_role`), y solo entonces firma el `PUT` con `createPresignedPutUrl()`.
- `supabase/functions/r2-upload-finalize/index.ts` — **desplegada (`ACTIVE`, version 1, `verify_jwt: true`).** Reautoriza la acción `finalize` contra el rol **actual** del caller (cierra el caso de un administrador degradado a otro rol entre `init` y `finalize`), hace un `HEAD` real server-side contra R2, y solo si el `HEAD` fue `200` llama a la RPC interna de finalize con los valores observados.
- `_shared/r2Client.ts` extendido con `createPresignedPutUrl()` (fail-closed: rechaza devolver una URL si `X-Amz-SignedHeaders` no incluye `host`, `content-type` e `if-none-match`) y `EXPECTED_BUCKET_NAME = "aveliza-files"`, sin modificar el comportamiento de `getR2Client()` para `r2-health`.
- `supabase/config.toml`: `[functions.r2-upload-init]` y `[functions.r2-upload-finalize]` con `verify_jwt = true` explícito, confirmado en el estado desplegado.

**Explícitamente NO implementado todavía (sigue fuera de alcance):**
- No hay UI de subida/visualización.
- No hay configuración CORS del bucket R2 para navegador (no hace falta hasta que exista un flujo real donde el navegador haga `PUT` cross-origin contra R2; la validación de este incremento se hizo server-to-server).
- No existen `r2-access`, `r2-delete` ni `r2-reconcile`.
- No se migró `farm-reference-media` ni `mileage-fuel-evidence` — esos flujos existentes en Supabase Storage no fueron modificados.
- No se configuró Public Access en ningún momento; el bucket sigue privado.
- Roles no-admin (`t1_programmer`, `driver`, `buyer`) siguen fuera de alcance para subir/ver/finalizar archivos.
- Validación de contenido real (magic bytes) sigue pendiente, necesaria antes de habilitar uploads no-admin.

### Smoke test end-to-end (checkpoint validado)

Con un administrador autenticado real:

1. `r2-upload-init` creó una fila `file_assets` en `pending`.
2. El `PUT` presignado devuelto respondió `HTTP 200` al subir un archivo de prueba (`image/png`, 67 bytes).
3. `r2-upload-finalize` respondió `ok=true`, `status=ready`, `size_bytes=67`.
4. La fila en base de datos quedó confirmada con `status=ready`, `declared_size_bytes=67`, `size_bytes=67`, `failure_reason=NULL`, `etag` presente, `finalized_at` presente.
5. Un segundo `finalize` sobre la misma fila respondió `HTTP 409`, `status=already_resolved` — la base de datos confirmó que esta segunda llamada no alteró la fila (guarda de concurrencia `WHERE status='pending'` de `file_asset_finalize_internal` funcionando como se diseñó).
6. La estrategia write-once vía `If-None-Match: *` firmado, validada empíricamente antes de implementar el incremento (ver historial de diseño), sigue siendo la vigente — este smoke test no la puso a prueba de nuevo directamente (no se intentó un segundo `PUT` sobre la misma key), solo confirmó el resto del flujo `init → PUT → finalize → already_resolved`.

**Artefacto de smoke test:** existe actualmente un único registro de prueba en `file_assets`/R2 asociado a esta validación (`status=ready`, `image/png`, 67 bytes, propósito exclusivamente técnico/smoke test — sin ningún objeto adjunto real de una Granja). No contiene información sensible más allá de eso. Su limpieza queda **pendiente de un procedimiento coordinado**: no se debe borrar manualmente sin coordinar metadata (`file_assets`) y objeto R2 a la vez, para no dejar inconsistencias — se resolverá cuando exista `r2-delete`, o mediante una limpieza manual explícitamente autorizada que borre ambos lados a la vez.

## Semántica de `upload_expires_at` (corregida en la revisión V5.1)

`upload_expires_at` se calcula **dentro de Postgres**, en `file_asset_create_pending_internal`, como `now() + interval '300 seconds'`, en el mismo instante en que se inserta la fila — es decir, **antes** de que la Edge Function llegue a firmar la URL real con `aws4fetch`.

Puntos importantes, documentados explícitamente para no repetir un error de diseño futuro:

- La magnitud del desfase entre `upload_expires_at` y el verdadero `X-Amz-Expires` firmado **no está garantizada** (depende de latencia de red, del round-trip de la RPC, y del runtime) — no se afirma que sea "de milisegundos".
- `upload_expires_at` **no es una frontera de seguridad**. La única frontera de seguridad real es la firma SigV4, verificada por R2 mismo, completamente ajena a Postgres.
- Por lo anterior, una futura `r2-reconcile` **no podrá** terminalizar una fila `pending` únicamente con la condición `now() > upload_expires_at AND HEAD=404`, porque la URL presignada real podría seguir siendo válida en R2 todavía durante ese margen. Antes de implementar reconciliación habrá que definir explícitamente un grace period conservador adicional, o mejorar la sincronización del timestamp con el instante real de la firma — ninguna de las dos cosas está decidida ni implementada todavía.

## Decisiones de seguridad vigentes

- **Todo el código R2 es server-side** (Edge Functions). El frontend nunca ve las credenciales R2 ni construye peticiones firmadas.
- **`R2_ENDPOINT`/`R2_BUCKET_NAME` nunca se aceptan desde el cliente** (body/query/header) — solo se leen de las variables de entorno del propio Edge Function.
- **Autorización nunca decidida con `service_role`**: toda decisión de "¿puede este usuario hacer X?" se resuelve con el cliente `caller` (anon key + JWT real), nunca con el cliente de `service_role`. `service_role` solo se usa, después de esa decisión, para invocar las dos RPCs internas que ni `anon` ni `authenticated` pueden alcanzar.
- **Reautorización contra el rol ACTUAL, no el histórico**: `file_asset_can_finalize` y las dos RPCs internas revalidan `is_active`/`role` del actor en el momento de cada llamada (con `SELECT ... FOR SHARE` sobre `profiles`, serializando contra `admin_set_user_role`/`admin_set_user_active`) — un administrador degradado a otro rol entre `init` y `finalize` no puede finalizar su propia subida pendiente, aunque siga siendo `uploaded_by`.
- **Logs sanitizados**: nunca se registra `Authorization`/JWT, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, el request firmado, ni la URL presignada (completa o parcial). Solo `correlation_id`, categoría, HTTP status y latencia.
- **URLs presignadas nunca se persisten**: se generan y se devuelven una sola vez, nunca se guardan en `file_assets` ni en ningún log.
- **`object_key` generado enteramente server-side**, nunca del filename del cliente; formato `assets/<uuid>/<uuid>.<ext>`, con `CHECK` adicionales que exigen que el primer segmento coincida con el `id` de la fila y que la extensión corresponda al `mime_type` declarado.
- **`entity_id`/`uploaded_by` sin FK** (identity-snapshot pattern, mismo precedente que `profile_access_audit`): seguro únicamente porque toda escritura de `file_assets` pasa 100% por las dos RPC internas, que validan existencia/autorización antes de insertar, y ambas columnas quedan congeladas desde el insert.

## Evolución planificada (no implementada todavía)

1. **Visualización/descarga**: `r2-access`, URLs `GET` firmadas de corta duración (≈60 s recomendado), gateadas por `status='ready'` + autorización de entidad, nunca persistidas.
2. **Eliminación**: `r2-delete` — soft-delete de metadata primero (`status='deleted'`, columnas `deleted_at`/`deleted_by` a agregar en esa migración), intento de `DELETE` físico después, con reconciliación para reintentos fallidos.
3. **Reconciliación de `pending` huérfanos**: `r2-reconcile`, con el grace period conservador pendiente de decidir (ver sección de `upload_expires_at` arriba).
4. **Roles no-admin**: extender `file_asset_entity_authorized` con ramas para `t1_programmer`/`driver` sobre otros `entity_type` (`route`, `fleet_unit`, etc.), cada una en su propia migración pequeña y revisable.
5. **Validación de contenido real**: para uploads no-admin, evaluar verificación de magic bytes en `finalize` — hoy el `Content-Type` firmado en el `PUT` no demuestra el contenido real del archivo; el incremento 1 acepta ese riesgo controlado por ser admin-only.
6. **CORS del bucket R2**: cuando exista un flujo real de navegador haciendo `PUT` cross-origin, configurar el bucket con `AllowedMethods: PUT, GET`, `AllowedHeaders: Content-Type, If-None-Match`, `ExposeHeaders: ETag`, orígenes explícitos (nunca `*`). No configurado todavía.
7. **Migración de `farm-reference-media`/`mileage-fuel-evidence`**: explícitamente fuera de alcance hasta que la fundación de `file_assets` esté probada y aprobada en producción.

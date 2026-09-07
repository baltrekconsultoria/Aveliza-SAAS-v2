# Cloudflare R2 Integration

Ver también: [ARCHITECTURE.md](ARCHITECTURE.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [DEVELOPMENT_RULES.md](../DEVELOPMENT_RULES.md)

## Estado real (checkpoint fundacional)

Cloudflare R2 es una integración **nueva y paralela** a `supabase.storage`. No reemplaza nada todavía:
`farm-reference-media` y `mileage-fuel-evidence` (ver [`DEVELOPMENT_RULES.md §13`](../DEVELOPMENT_RULES.md)) siguen viviendo en Supabase Storage sin cambios.

Lo único implementado hasta ahora:

- `supabase/functions/_shared/r2Client.ts`: construye un cliente S3-compatible firmado (`aws4fetch@1.0.20`) a partir de los secretos de Edge Functions (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_REGION`). No sube, descarga, lista ni elimina objetos.
- `supabase/functions/r2-health/index.ts`: Edge Function de diagnóstico. Requiere JWT válido + rol `administrator` activo. Ejecuta un `HEAD` (S3 `HeadBucket`) contra el bucket `aveliza-files` y responde únicamente `{ ok, status, correlation_id, latency_ms }`.
- `supabase/config.toml`: sección `[functions.r2-health]` con `verify_jwt = true` explícito.

Bucket R2 (`aveliza-files`) permanece privado (sin Public Access), igual que la intención original de seguridad para R2 documentada en `AI_CONTEXT.md §11`.

## Decisiones de seguridad de esta fundación

- **Todo el código R2 es server-side** (Edge Function). El frontend nunca ve las credenciales R2 ni construye peticiones firmadas.
- **`R2_ENDPOINT` nunca se acepta desde el cliente** (body/query/header) — solo se lee de las variables de entorno del propio Edge Function, y se valida/normaliza antes de usarse: debe ser `https://`, el host debe matchear `*.r2.cloudflarestorage.com`, sin path/query/fragment, y se le quita cualquier `/` final.
- **Logs sanitizados**: nunca se registra el header `Authorization`/JWT, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, el request firmado, sus headers SigV4, URLs presignadas, ni contenido de secretos. Para errores de R2 solo se registra `correlation_id`, categoría de error, HTTP status (cuando existe) y `latency_ms`.
- **`r2-health` no expone objetos**: usa `HEAD` (`HeadBucket`), nunca `ListObjectsV2` ni `GetObject`.
- **Respuesta pública mínima**: `{ ok, status, correlation_id, latency_ms }` — sin nombre de bucket, endpoint, región ni cuenta, aunque quien llama ya sea administrador.
- **Timeout corto** (5s) en la petición HEAD a R2 para no colgar la función.
- **Patrón JWT/rol idéntico al resto del proyecto** (`admin-invite-user`, `admin-create-driver-user`): CORS por whitelist (`AVELIZA_ALLOWED_ORIGINS`), `verify_jwt` a nivel de plataforma + `caller.auth.getUser(jwt)` + verificación de `profiles.role`/`profiles.is_active` con un cliente construido con la anon key (nunca `service_role` para esta verificación).

## Evolución planificada (no implementada todavía)

Cada fase siguiente es una Edge Function nueva que reutiliza `getR2Client()` de `_shared/r2Client.ts`, y requiere su propia aprobación antes de escribirse:

1. **Subida segura**: Edge Function que emite una URL `PUT` firmada de corta duración, gateada por rol + pertenencia a la entidad (ej. chofer dueño de la ruta, o administrador). Nunca sube el archivo a través del Edge Function mismo salvo que el tamaño lo justifique.
2. **Visualización**: URLs `GET` firmadas de corta duración generadas bajo demanda, nunca persistidas ni públicas.
3. **Descarga**: mismo mecanismo que visualización, con `Content-Disposition: attachment` cuando corresponda.
4. **Eliminación**: Edge Function que valida ownership/rol, marca soft-delete en la metadata de Postgres primero (mismo patrón que `is_active` en `farm_reference_media`) y solo entonces emite un `DELETE` firmado.
5. **URLs firmadas**: mecanismo común (probablemente una función helper en `_shared/`) para no duplicar la lógica de expiración/firma entre subida/visualización/descarga.
6. **Metadata en Supabase**: nueva tabla vía migración aparte (no incluida en este checkpoint), con RLS de solo-lectura + RPC `SECURITY DEFINER` para escritura, siguiendo [ADR 0005](adr/0005-rpc-rls-boundary.md). Postgres guarda solo `storage_bucket`/`storage_path`/`mime_type`/`size_bytes`/ownership — nunca el archivo.
7. **Autorización por entidad/usuario**: cada operación (subida/visualización/descarga/eliminación) valida pertenencia real (granja, ruta, unidad, log de kilometraje) antes de firmar cualquier URL — nunca una firma "libre" sobre el bucket completo.

Explícitamente fuera de alcance hasta que estas fases se aprueben una por una: migrar `farm-reference-media` o `mileage-fuel-evidence` a R2, UI de subida/visualización, y CRUD genérico de documentos.

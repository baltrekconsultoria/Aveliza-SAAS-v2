# DB-02-N — Diagnóstico del HTTP 400 en la carrera real (23/11/2026)

## Resultado observado desde Windows / Node 22

El usuario de TI ejecutó `scripts/qa/t2CreateNextConcurrency.qa.mjs --execute` con JWT válido del Administrador QA y obtuvo:

- Carga C-001 `10608e68-cd0d-4add-9979-44853e427d6d`.
- Solicitud A: `request_key=0d446232-c94f-4af0-b5f3-86a182284805`, HTTP 400 `T2_BAD_REQUEST`, `request_id=811a87e7-8c37-4d44-88b5-c839e238f132`.
- Solicitud B: `request_key=19798b79-9972-4712-b3db-8eb433dcfc06`, HTTP 400 `T2_BAD_REQUEST`, `request_id=9530fc2a-7fcb-4c6c-a04f-d1f3f80b4b48`.
- Superposición de solicitudes *in-flight* medida en cliente: 1272 ms.
- Replay no ejecutado porque no hubo clave ganadora.
- Resultado: `REVIEW_REQUIRED`; esto **no acredita** locks o concurrencia transaccional PostgreSQL.

## Evidencia corroborada

- Supabase Unified Logs del intervalo **2026-11-23 15:09:30–15:12:30 UTC**: ambas solicitudes alcanzaron `t2.private_permission_command(uuid,text,jsonb,uuid)` y abortaron en **línea 12: `RAISE EXCEPTION 'T2_BAD_REQUEST'`**, SQLSTATE P0001. Edge function desplegada v1, error normalizado como HTTP 400. Los logs no se copiaron íntegros al repositorio por contener metadatos de sesión/red.
- Contrato DB verificado: `p_actor` y `p_request_key` deben ser UUID no nulos; `p_operation` debe ser uno de los cinco nombres admitidos; `jsonb_typeof(p_payload)` debe ser `object`.
- El Gateway verifica JWT y `request_key` UUID antes de invocar SQL, y el runner envía el nombre `load.create_next`. Por exclusión de condiciones iniciales, la causa probable es **doble codificación JSONB del parámetro payload**.
- Código desplegado hasta v1: `${JSON.stringify(payload)}::jsonb`. En Postgres.js v3.4.7, el tipo `jsonb` puede inducir serialización JSON de un JS `string` ya serializado; termina como escalar JSON en lugar de objeto.
- Verificación SQL de solo lectura: `jsonb_typeof('{"x":1}'::text::jsonb)='object'`; `jsonb_typeof(to_jsonb('{"x":1}'::text))='string'`. Esto confirma la semántica de la conversión, **pero aún requiere validación en vivo de la corrección aplicada**.
- Conciliación posterior al incidente: C-001 permanece, **0 C-002**, **0 operaciones `load.create_next`**, **0 eventos `AUTO_INHERITED`**, 3 grants de C-001 intactos, derecho Admin `load.create_next=true`. Ningún `request_key` fallido quedó confirmado.

## Parche versionado, pendiente de despliegue

En `supabase/functions/t2-permissions/index.ts`, se cambió **solamente el casteo del parámetro** para garantizar que la entrada ya serializada sea primero un texto:

```ts
// Antes
${JSON.stringify(payload)}::jsonb

// Después
${JSON.stringify(payload)}::text::jsonb
```

Los parámetros siguen enlazados de forma segura por el cliente SQL (sin interpolación de strings SQL manual), y no se han relajado RLS, permisos ni validaciones. La consulta de verificación del contenido versionado confirmó el patrón nuevo y la eliminación del patrón defectuoso.

**Commit final del parche:** `9c490f2ae5904e0a496782151fc3f64f9f87102a`.

**No se ha redesplegado todavía la Edge Function** (permanece v1). Requiere aprobación explícita de TI para actualizar el endpoint QA compartido y repetir la carrera una sola vez, conciliando previamente C-001. Tras redespliegue, validar login, lectura de `permission.check`, HTTP 200+409, replay ganador, herencia de dos grants, auditorías, y limpieza selectiva. Mantener PR #30 en estado DRAFT / NO GO frontend.

# PERSIST-07.3A — Aceptación integrada de consulta T2

Fecha: 26/11/2026  
Rama: feat/f2-t2-persistence-foundation-20261125  
Corte de código: 36e6d180e4969e25b61a8a54c73c72ed607b9a8a

## Resultado

**CI PASS; validación integral de consulta en fixtures desechables. No es GO productivo.**

### Evidencia CI

- PERSIST-01..05 push [45852790722](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45852790722) y PR [45852803304](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45852803304): SUCCESS.
- PERSIST-06/07 push [45852790514](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45852790514) y PR [45852802298](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45852802298): SUCCESS. Jobs postgres, hosted-edge-negative, p07-closed-install y cloud-write-core SUCCESS.
- La UI montada verifica los tres módulos: despacho, compras/pesadas y reparto; política de módulos administrador/chofer; rechazo de scope SYNTHETIC_QA, denegación, mismatch de contexto y ausencia de controles de escritura/evidencia.
- El test PostgREST firmado verifica snapshots de los tres módulos con fixtures de CI, denegación de actor ajeno en recepción y ejecución de ARRIVE por el controlador de reparto. Simula pérdida del ACK HTTP después del commit, recupera por recibo y comprueba que no se duplica la escritura.
- Las suites anteriores conservan P07_OPENING_MANIFEST_PASS, P07_FRONTEND_RPC_BOUNDARY_PASS, P07_FRONTEND_RPC_HTTP_PASS, P07_CONTEXT_CATALOG_HTTP_PASS y P07_POSTGREST_HTTP_PASS.
- El primer intento de PostgREST sobre SHA 85e0a6b falló sólo porque el test esperaba HTTP 403 exacto y PostgREST devolvió 400 para una denegación de acceso cruzado. Se corrigió el test para aceptar cualquier respuesta 4xx (denegación), sin relajar la autorización ni aceptar 2xx. SHA de corrección 36e6d18 y CI completo arriba SUCCESS.

## Matriz de aceptación

| Dominio | Validación | Resultado |
|---|---|---|
| Despacho | RPC HTTP firmado, lectura de carga y controlador con recuperación de ACK | PASS |
| Recepción | RPC HTTP firmado, proyección de lote/ticket y máscara READ sin grants de escritura | PASS |
| Reparto | RPC HTTP firmado, proyección de ruta y llegada por controlador | PASS |
| Recuperación | Pérdida de respuesta después de commit, recibo por request_key, sin reenvío | PASS |
| Identidad | Token/sesión y actor exactos, revocación y grants en Postgres desechable | PASS |
| UI administrador | Tres módulos visibles; sólo lectura | PASS |
| UI chofer | Sólo reparto visible; sólo lectura | PASS |
| Fallo cerrado | Scope QA, denegación y contexto no coincidente limpian la vista | PASS |
| Evidencia UI | No se muestran inputs de archivos ni controles de escritura | PASS |
| Supabase Auth real / navegador conectado | No ejecutado | PENDIENTE |
| Apertura física de inventario / datos T2 productivos | No ejecutado | PENDIENTE |

Los tests HTTP y SQL usan Postgres/PostgREST locales de GitHub Actions, identidades, sesiones, cargas, lotes, rutas y tokens sintéticos. No prueban una sesión real de Supabase Auth, no leen datos productivos y no constituyen evidencia de stock físico.

## Estado del Supabase compartido — sólo lectura

Ejecutado PERSIST07_CUTOVER_READINESS_PREFLIGHT.sql y consultas agregadas adicionales. Sin DDL/DML, migración, cambios de roles, grants, secretos, deploy ni activación.

| Indicador | Observado | Lectura |
|---|---:|---|
| Cloud RO / RW / evidence | false / false / false | Gates cerrados |
| RPC P07 ejecutables por authenticated | 0 | No expuestas |
| Duties T2 vigentes / grants T2 vigentes | 0 / 0 | Sin permisos operativos |
| Registros t2.loads | 2 | Ambos con unidad activa y perfil de conductor activo |
| Espejos en persist06_cloud_inventory.loads | 0 | Falta vincular esos 2 registros al ámbito Cloud |
| Stock / demanda / reservas T2 | 0 / 0 / 0 | No hay apertura de inventario |
| Stock / lotes / rutas P06 Cloud | 0 / 0 / 0 | Sin importación P06 |
| Órdenes de compra T1 | 348 | Fuente T1; no equivale a demanda de reparto T2 |
| Rutas T1 programadas | 494 | Fuente T1; no equivale a rutas T2 |
| Diferencia de revisión comercial / capacidad efectiva faltante | 12 / 25 | 37 rutas distintas, sin solapamiento |

De las dos cargas en T2, ambas tienen unidad activa y perfil conductor activo, pero ninguna cuenta con espejo en persist06_cloud_inventory.loads. No asignarles un ámbito productivo hasta confirmar su procedencia, versión y continuidad. Los 348 pedidos de compra T1 y las 494 rutas programadas no se importan automáticamente como demanda ni rutas de reparto T2. Las 37 rutas observadas sólo requieren reconciliación si el funcional confirma que alguna forma parte de la fuente de T2.

Cero filas en inventario T2 no significa almacén vacío. No hay acta de conteo ni certificación de vacío. No inventar saldos ni reservas para desbloquear la prueba.

## Bloqueos reales para P07.3B / cutover

1. Resolver procedencia, estado y versión de las dos cargas T2 y vincularlas con fuentes autorizadas; no copiar registros sintéticos ni crear espejos a ciegas.
2. Definir fuentes autorizadas de demanda de reparto, líneas comerciales, compras/recepción y producto/dimensiones; las compras T1 no son por defecto pedidos de reparto.
3. Obtener corte de inventario firmado por almacén: conteo por ubicación/lote/producto/unidad o certificado explícito de almacén vacío. Conciliar cualquier reserva, carga en tránsito o compromiso abierto antes de abrir.
4. Aprobar matriz funcional de duties y grants por usuario, módulo, contexto y operación, con vigencia/revocación; no concederlos masivamente por el hecho de activar para todos los usuarios.
5. Implementar un scope PRODUCTIVE separado del scope SYNTHETIC_QA en motor, RPC y RLS; hoy el catálogo y las tablas de Cloud siguen etiquetados como QA y el frontend productivo los rechaza correctamente.
6. Completar integración de Auth real, despliegue, smoke test con usuario autorizado, recuperación de sesión, recibos y evidencias; gates continúan OFF hasta el cutover aprobado.

La activación general sin piloto sigue siendo el objetivo, pero “todos los usuarios” significa todos los usuarios elegibles con sus permisos funcionales correctos, no grants universales ni omisión de controles.

## Repositorio

- Política de módulos: src/features/warehouseT2/persist07AccessPolicy.ts.
- UI integrada: scripts/qa/persist07ConnectedReadAllModules.qa.tsx.
- PostgREST integrado: scripts/qa/persist07PostgrestHttp.qa.mjs.
- Preflight Cloud: docs/persist07/PERSIST07_CUTOVER_READINESS_PREFLIGHT.sql.

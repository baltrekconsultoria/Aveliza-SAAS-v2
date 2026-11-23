# DB-02-N · QA posterior: idempotencia, exclusividad y límites de JWT

**Fecha:** 2026-11-20 (Perú).  
**Destino:** Supabase compartido `tvwjtuotawpamkgtiote`.  
**Alcance real:** comandos PostgreSQL contra BD real con identidades existentes consultadas desde BD; solicitudes lanzadas por el conector SQL. **No se emitieron JWT QA nuevos ni se invocó el endpoint HTTP con un JWT legítimo**.

## Resultados

1. Preflight: las tablas T2 de operación, duties, grants y auditoría estaban vacías.
2. Se insertaron **dos cargas raíz sintéticas** T2 vinculadas a una unidad existente, un perfil Administrador activo y un Chofer activo realmente asignado a esa unidad. Los datos del módulo público no fueron modificados. Se creó únicamente el duty T2 temporal y grants sobre cargas QA, junto con dos atestaciones **sintéticas para test**, que no equivalen a evidencias de negocio.
3. Escenario A, solicitudes con **mismo** `request_key` y payload: la primera devolvió un nuevo sucesor C-002 e hizo heredar **2** grants (transfer.record y empty.record); la otra devolvió `replayed=true` y exactamente el mismo ID de carga. No hubo duplicación.
4. Escenario B, solicitudes con **distinto** `request_key` sobre una segunda raíz: una creó C-002; la otra fue rechazada con `T2_SUCCESSOR_ALREADY_EXISTS`. Conteo final: **un sucesor**, exactamente **dos grants heredados**.
5. Los comandos se lanzaron usando `Promise.all` en el orquestador y las llamadas PostgreSQL fueron procesadas exitosamente. **No puede afirmarse solapamiento transaccional comprobado**: la observación `pg_stat_activity` reportó cero esperas de lock y una conexión activa durante el muestreo. Por ello la concurrencia simultánea multisesión continúa **pendiente de un runner con conexiones directas independientes**.
6. Limpieza controlada tras test: eliminar auditoría y operaciones QA, grants descendientes y raíz, readiness, sucesores y raíces, duty temporal. Verificación final: `loads=0`, `operational_duties=0`, `action_grants=0`, `permission_audit_events=0`, `permission_operations=0`, `load_readiness=0`.

## Estado por gate

| Criterio | Resultado |
|---|---|
| Idempotencia/replay funcional en PostgreSQL remoto | **PASS** |
| Un sucesor ante solicitudes incompatibles | **PASS** |
| No persistencia de fixtures QA tras limpieza | **PASS** |
| Dos transacciones verdaderamente superpuestas comprobadas | **PENDIENTE** (no demostrado) |
| Verificación de Auth JWT real a través de Edge Function | **PENDIENTE** |
| Pruebas de autorización HTTP con cuenta QA Administrador/Chofer | **PENDIENTE** |
| Validación real de origen QA Hostinger / CORS | **PENDIENTE** |
| Integración frontend T2 | **NO INICIADA** |

## Motivo del bloqueo HTTP/JWT

El acceso conectado a Supabase proporciona DDL/SQL, estado de Edge Functions y observabilidad, pero **no una operación para obtener la sesión autenticada del Administrador/Chofer QA ni una llamada HTTP arbitraria con headers**. El runtime de ejecución disponible para scripts tampoco puede resolver DNS de Supabase. Existen perfiles activos con roles necesarios, pero conocer sus UUID o correos no da derecho a generar JWTs en su nombre. No se recopilaron ni divulgaron passwords ni tokens.

**No se creó un endpoint de bootstrap de Auth privilegiado**, ni se rotaron contraseñas de cuentas reales, ni se habilitaron extensiones HTTP salientes en PostgreSQL compartido; estas alternativas aumentarían el riesgo en la base sin respaldo.

## Preparación para completar los gates

El script de lectura `scripts/qa/t2PermissionsRemote.qa.mjs` ya fue versionado y requiere variables de entorno QA privadas (ver `docs/db02n/DB02N_PRIVATE_PERMISSIONS_IMPLEMENTATION_QA_20261120.md`). Debe ejecutarse desde un runner TI con salida HTTPS y credenciales QA aprobadas. Probar ambas identidades reales y guardar únicamente resultados anonimizados.

Para **concurrencia HTTP positiva**, crear dos cargas raíz **sintéticas**, auditadas y con retorno verificado solo para prueba, con un Auxiliar QA autorizado y un Chofer QA ligado a roster válido; lanzar dos `fetch` HTTP simultáneos por escenario y registrar tiempo/espera real, idempotencia, exactamente un sucesor y dos grants. No sustituir esa evidencia por los tests SQL de esta acta. Finalizar con limpieza y verificación de cero filas QA.

**No GO** para interfaz T2 hasta JWT Auth real, concurrencia simultánea demostrada y gates funcionales de stock/retorno P01/P02.

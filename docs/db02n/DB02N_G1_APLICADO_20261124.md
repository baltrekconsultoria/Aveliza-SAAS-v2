# DB-02-N · Ejecución real G1 (24-11-2026)

**Proyecto**: `tvwjtuotawpamkgtiote`, mismo Supabase compartido con T1. **Autorización**: TI pidió continuar explícitamente sin respaldo el 24/11/2026. **Riesgo residual**: no existe respaldo restaurable acreditado. Una reversión de funciones NO recupera datos.

## G1: resultado en vivo — PASS

Se aplicó exclusivamente un cambio transaccional a estas funciones privadas `t2`, con comparación de hash MD5 anterior (bloqueo por drift) y aserciones dentro de la misma transacción. En caso de error, la transacción habría deshecho los tres reemplazos.

| Función | MD5 previo | MD5 tras G1 | Cambio |
| --- | --- | --- | --- |
| `t2.private_subject_eligible(uuid,uuid,text)` | `f867c2851477a96ea3c7b5276f95f1bb` | `1b2d4753e95df49f72d2311934e4d0f2` | Asignación activa: `end_date IS NULL` |
| `t2.private_permission_command(uuid,text,jsonb,uuid)` | `6533369b5ad2ecaf659683518ad841dd` | `b388a3e7a2ec4fd409988da5780a5b31` | Misma regla al crear sucesor |
| `t2.private_revoke_preview(uuid,uuid,text)` | `c56b17a2d61973a6691d10682afe46dd` | `a22845dbe651358221e5cda3ad668f86` | Rechazo expreso de `mode=NULL` |

**Postflight independiente**: el Chofer asignado a C-001 tiene `transfer.record=true` y `empty.record=true`. La revocación con alcance NULL fue rechazada en la transacción de comprobación. `anon`, `authenticated` y `service_role` continúan sin EXECUTE en las tres funciones. Cargas=1; sucesoras=0; grants=3; eventos=5 (sin DML ni alteración de datos operativos).

**Edge Function**: `t2-permissions` actualizada de **v2 a v3**, `status=ACTIVE`, `verify_jwt=true`. El código desplegado coincide exactamente con `supabase/functions/t2-permissions/index.ts` del PR #36. El único cambio frente a v2 es un bloque de validación de entrada en la operación `revoke`: UUID de grant, `mode` explícito, `expected_count` entero positivo y `reason` no vacío y acotado. Se conserva la obtención de identidad por Supabase Auth y no se habilitaron nuevas operaciones.

Se consultó el advisor de seguridad después de G1; las advertencias de RLS sin políticas en `t2` corresponden al diseño privado y deny-by-default (el esquema no es accesible a `anon`/ `authenticated`). Las advertencias sobre otros objetos `public` son un frente de mantenimiento separado y **no fueron modificadas**.

## Reversión acotada

`docs/db02n/DB02N_G1_FUNCTION_ROLLBACK_REVIEW.sql` prepara deshacer sólo los cambios de las 3 funciones con comprobaciones de drift. Si hay un incidente de API, se puede volver a publicar la versión v2 de `t2-permissions` a partir del commit previo. **Nada de esto sustituye un dump restaurable.**

**Deuda de migraciones**: G1 se aplicó mediante `execute_sql` transaccional; este hecho no crea una fila en `supabase_migrations.schema_migrations`. Antes de un `supabase db push` o un merge de ramas, generar una nueva migración mediante la versión actual de Supabase CLI, incorporar los cambios ya aplicados y reconciliar su estado sin ejecutar DDL duplicado. No reejecutar la migración DB-02-N original.

## G2/G3

Aún NO se ejecutaron llamadas HTTP/JWT mutantes de creación de C-002 o revocación. La herramienta de administración de Supabase no tiene las sesiones privadas de un **Administrador QA** y un **Chofer QA**; nunca sustituir pruebas de autenticación con invocaciones SQL privilegiadas que podrían fingir un actor.

La prueba de carrera exige dos cuentas QA reales, consulta previa de permisos, dos solicitudes concurrentes con keys diferentes, 1 éxito y 1 conflicto de sucesor, 2 grants heredados, replay de la misma solicitud y postflight SQL.

La prueba de revocación exige exactamente los 2 grants heredados de C-002, un `LOAD_ONLY` y un `SUBTREE` sobre hojas, comparación del alcance y denegación efectiva con el mismo JWT, preservando grants de C-001. El cambio de wrappers admite la opción **`SIN_RESPALDO_RIESGO_ACEPTADO_T2_QA`** por decisión expresa de TI, sin forzar una declaración falsa de que existe respaldo.

**G4** (`SUBTREE` con descendientes C-003): no queda acreditado al revocar C-002 como hoja. Debe probarse por separado contra fixtures controladas de 3 niveles.

**Estado global**: G1 PASS; G2/G3/G4 PENDIENTES. NO GO para producción T2.

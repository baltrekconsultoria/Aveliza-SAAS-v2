# DB-02-J | Entrega a TI y habilitación controlada de staging Supabase

**Fecha:** 2026-11-20. **Tipo:** checklist de aceptación, seguridad, costo y despliegue.  
**Estado actual:** **LISTO PARA REVISIÓN TI; NO DESPLEGADO EN SUPABASE STAGING**.

## 1. Verificación de disponibilidad de entorno

Consultada la **conexión Supabase «Avicola Aveliza»** en modo de solo lectura:

| Indicador | Resultado |
|---|---|
| Organización accesible | `eyvqfsgryeadoscsuptj` (plan **Free**) |
| Proyectos listados | **1**: `tvwjtuotawpamkgtiote`, `ACTIVE_HEALTHY` |
| Región actual | `us-west-2` (no seleccionar región de nuevo staging por inferencia) |
| Branches de proyecto operativo | **0** |
| Staging independiente identificado y autorizado | **NINGUNO** |
| `public.app_role` actual | `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer` |
| Entorno T2 operativo | Aún sin esquemas `t2` ni `t2_qa` según metadatos verificados previamente |
| SQL real de permisos y RLS | **NO ejecutado** |

La solicitud de preparar y llevar el contrato a «un entorno Supabase de pruebas autorizado» **no identifica todavía un `staging_ref` existente, dueño/facturador ni cuota de proyecto/branch**. No está justificado escribir en el proyecto operativo ni generar recursos de facturación. **No utilizar `tvwjtuotawpamkgtiote` como staging improvisado**.

## 2. Condiciones de autorización que TI debe registrar

| Control | Dato/evidencia que aporta TI | Estado |
|---|---|---|
| STG-A | Organización/cuenta propietaria autorizada para staging (puede ser diferente de la operativa) | PENDIENTE |
| STG-B | Proyecto staging **existente** y su `project_ref`, o autorización de crear nuevo proyecto/branch | PENDIENTE |
| STG-C | Coste presupuestado y aprobación expresa del responsable económico; si costo confirmado es 0, registrar cotización | PENDIENTE |
| STG-D | Responsable técnico owner, política de acceso, fecha de baja y límites | PENDIENTE |
| STG-E | Datos sintéticos, claves y usuarios totalmente separados; prohibida copia de perfiles, movimientos o pedidos reales | PENDIENTE |
| STG-F | Aprobación P06-A/B/C/D de [contrato técnico](DB02J_P06_PERMISSIONS_INHERITANCE_REVOCATION_TECH_CONTRACT.md) | PENDIENTE |
| STG-G | Plan de rollback de ese staging, checklist de JWT/RLS y responsable QA | PENDIENTE |

**Acción previa obligatoria:** que TI/cliente especifique organización elegida y confirme/acepte la cotización real del proveedor. Consultar **costo por herramienta Supabase sobre la organización elegida** antes de `create_project` o `create_branch`. La creación puede conllevar facturación aunque el proyecto operativo esté en Free. No inventar precios ni afirmar que será gratis.

## 3. Orden de implementación una vez autorizado el staging

1. **Anclar identidad:** el ID del staging autorizado se documenta aquí y en variables de CI de ámbito staging. Verificar que `staging_ref != tvwjtuotawpamkgtiote` y que no existe riesgo de un backend productivo conectado por la URL.
2. **Preparar rama/entorno:** preferir un **proyecto separado**, no branch conectado al operativo, por independencia de Auth, datos y credenciales. Crear con permisos mínimos y sin acceso desde frontend de producción, Make o SharePoint real. Las branches de proyecto existente solo con análisis explícito de billing/merge y reversión.
3. **Revisar CLI vigente:** `supabase --version`, `supabase --help`, `supabase db --help`, `supabase migration --help`. Desde CLI v3 (noviembre 2026) los comandos apuntan por defecto a la pila local y cambios hosted piden confirmación; NO confiar en instrucciones antiguas.
4. **Construir migración real APROBADA por TI** desde DB02-J, no copiar SQL prototipo `DO NOT APPLY` ni ejecutar scripts de QA en producción. Mantener `t2` esquema privado sin exposición Data API de inicio, con FKs, límites de permisos, auditoría y RLS deny-all. Generar un archivo versionado mediante `supabase migration new ...` en la rama autorizada tras revisar ayuda.
5. **Recrear cuentas sintéticas exclusivamente en staging** para Auxiliar, Chofer, Administrador gestor/no gestor y QA Viewer, vinculadas al perfil y conductores/unidades ficticias.
6. **Implementar transacción real:** C-002 y grants heredados con unicidad/idempotencia/locks, sin permisos adicionales ni despacho; revocación load-only vs subtree según **decisión TI expresa**, no por supuesto.
7. **Seguridad:** validar `auth.uid()`, perfil activo, vigencia, RLS, ejecución RPC privada, denegaciones y permisos revocados. No permitir `TO authenticated` sin predicado por carga ni funciones elevadas con `EXECUTE PUBLIC`.
8. **QA funcional:** ejecutar [matriz de casos](DB02J_P06_PERMISSIONS_INHERITANCE_REVOCATION_TECH_CONTRACT.md#f-matriz-de-prueba-exigida-antes-del-go) y pruebas de concurrencia reales; grabar resultados técnicos, sin usuarios reales ni secretos. Repetir rollback rehearsal solo en staging.
9. **Aprobar gates con evidencia:** TI/Data firma P06 y P10; funcional valida alcance de revocación; P07/P08 quedan respaldados por costo/owner/ref. **No** afecta `development` o Supabase de producción hasta proceso de release posterior.

## 4. Pruebas disponibles AHORA sin proyecto staging

- [Simulador QA actual](../../tools/db02h/permissions-qa.cjs): herencia de Chofer por carga/vehículo, permisos existentes, revocación por carga y `SUBTREE` candidato, auditoría y controles ficticios.
- [Suite de pruebas](../../tools/db02h/permissions-qa.test.cjs): validación reproducible con `node --test`, no conecta a Supabase.
- [GitHub Actions de DB02-J](../../.github/workflows/t2-db02j-staging-handoff-qa.yml): ejecuta las pruebas, comprueba gates aún abiertos y **rechaza** modificaciones de backend, migraciones o producción.

**No confundir:** Node mock PASS ≠ PostgreSQL transaccional PASS ≠ Supabase JWT/RLS PASS. El último exige un staging real autorizado.

## 5. Acta para firma de TI / Funcional / Seguridad

| Revisión | Responsable (internamente) | Estado | Evidencia mínima para cierre |
|---|---|---|---|
| Mapeo Auxiliar a cuenta actual | TI + Operaciones | PENDIENTE | Registro de cuenta/función en almacén privado autorizado |
| Gestión inicial de Administradores de permisos T2 | TI/Data | PENDIENTE | Procedimiento antiautoelevación y auditoría |
| Revocación `LOAD_ONLY` versus `SUBTREE` y cambio de Chofer | Funcional + TI | PENDIENTE | Decisión firmada, impacto de hijos y alcance |
| DDL/API/RLS y plan de migración | TI + Seguridad | PENDIENTE | PR revisado, pruebas negativas y plan rollback |
| Staging separado y costo | Dueño de cuenta + presupuesto | PENDIENTE | `staging_ref`, organización, cotización, aprobación de costo |
| Pruebas JWT/RLS con usuarios falsos | QA + TI | BLOQUEADO POR STAGING | Logs sin datos personales, casos T07–T12 |
| Autorización de producción | Owner técnico + funcional | **NO SOLICITADA** | Gates generales de DB02D, no solo P06 |

**Regla de seguridad:** hasta que TI firme, no crear staging externo, migrar, invitar usuarios reales a QA, desplegar Edge Functions ni publicar `service_role`.

## 6. Decisión inmediata requerida para habilitar un Supabase remoto

El responsable debe indicar: **organización Supabase elegida** y **si se utilizará un proyecto de pruebas existente o se autoriza cotizar uno nuevo**, con owner y aceptación expresa de cualquier costo comunicado. Si dispone de un proyecto ya aprobado, basta `staging_ref`, owner y la confirmación de que no contiene datos productivos.

La existencia de una única organización conectada no sustituye la elección de organización exigida para crear un proyecto. Cualquier recurso externo se ejecutará solo después de esos controles.

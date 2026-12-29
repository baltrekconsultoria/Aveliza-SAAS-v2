# Acta de ejecución · Aveliza F2 INT-04 A1 SCHEMA_ONLY

**Fecha:** martes 24/11/2026. **Zona:** America/Lima.  
**Proyecto remoto:** `tvwjtuotawpamkgtiote` (mismo Supabase compartido T1/T2).  
**Autorización:** TI autorizó expresamente A1 y solicitó cerrar integración/ventana en esta conversación.  
**Estado de operación:** **A1 APLICADO Y VERIFICADO / PASS**. **A2/A3/A4 NO AUTORIZADOS**.

## 1. Integración y preparación

- Rama controlada: `qa/f2-t2-a1-integrated-20261124`, PR [#49](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/49), sin merge hacia `development` ni `main`.
- Seguridad PR #42 incorporada mediante PR de integración #47 (`6de0eb2df5ae36f2d2b7e4460946dcfe5b1e9888`).
- Canary A2 OFF, documentación y CI incorporados mediante PR #48 (`74cc92a75da06b217c7eb6bd75145c23c6b94d08`).
- DB02-M/N/G1: importadas **solo las migraciones y el código T2 de permisos** de la rama DB02-N, sin mezclar cambios incompatibles de UI/HMI hardware. La ruta de merge completo #46 queda superada.
- El historial remoto incluye una migración T1 **20261030153122_t1_mileage_report_read_access**, ausente de las ramas QA originales: recuperada desde `development` y preservada sin ejecutarse nuevamente.
- Comparación de nombres/versión: **77/77 migraciones remotas anteriores al cambio** representadas en `supabase/migrations` integrado.
- Pipeline PostgreSQL 17 descartable, seguridad npm, contratos INT-02/03/04B y canary estático: PASS antes de operar sobre la base real. El SQL A1 probado corresponde a `docs/int04/INT04_A1_SCHEMA_ONLY_REVIEW.sql`.

## 2. Ventana y riesgo TI

Registro de autorización y límites: `docs/f2/F2_T2_INT04_A1_TI_VENTANA_RIESGO_20261124.md`.  
**Preflight remoto:** 13:10:44 (Lima), 24/11/2026.  
**Postflight remoto:** 13:12:53 (Lima), 24/11/2026.  
Ventana de intervención efectiva limitada a esas verificaciones y migraciones, sin afirmar una cita administrativa ni un respaldo.

**Riesgo residual:** NO se verificó un backup restaurable ni prueba de PITR/restore. La autorización TI se aplicó estrictamente a la adición de tablas **vacías** con transacción y límites de espera; no se interpretó como permiso para escribir stock, modificar T1 ni ejecutar el rollback. Reversión futura solo mediante cambio autorizado, cero filas, sin dependencias externas y script `docs/int04/INT04_A1_ROLLBACK_REVIEW.sql` (RESTRICT; nunca CASCADE).

## 3. Migraciones remotas aplicadas (éxito confirmado)

| Operación | Versión registrada remotamente | Resultado | Efecto |
| --- | --- | --- | --- |
| DB02-N G1 forward | `20261124181213_db02n_g1_forward_reconciliation` | **SUCCESS** | Ya existían los tres hashes corregidos: NO-OP funcional; entrada de migración nueva |
| INT04 A1 SCHEMA_ONLY | `20261124181241_t2_int04_a1_schema_only` | **SUCCESS** | Crea exactamente nueve tablas privadas nuevas, índices, checks/FKs y FORCE RLS |

**Observación de versión:** las dos sentencias SQL fueron generadas y probadas primero como migraciones de CLI con marcas de tiempo distintas. El conector de gestión Supabase asignó **versiones remotas nuevas** al aplicarlas. Para evitar deriva futura de `db push`, GitHub integró el mismo contenido SQL con los **dos identificadores remotos efectivamente registrados**, eliminando los nombres CLI no aplicados de la rama QA. Se conserva el historial de generación original en commits Git; las dos migraciones de fundación DB02-M/N nunca se modificaron.

## 4. Preflight/postflight de estructura y exposición

| Indicador | Preflight | Postflight |
| --- | ---: | ---: |
| Tablas T2 totales | 6 | **15** |
| Tablas INT04 `inventory_*` | 0 | **9** |
| Filas en las 9 tablas nuevas | No existían | **0 en todas** |
| FORCE RLS en nuevas tablas | — | **9/9** |
| RLS policies permisivas nuevas | — | **0** |
| Nuevos grants SELECT a `anon`/`authenticated`/`service_role` | — | **0** |
| Función mutante `t2.private_inventory_command` | 0 | **0** |
| Migraciones totales | 77 | **79** |
| Hashes G1 | 3/3 correctos | **3/3 sin cambios** |
| `t2.loads` | 2 | 2 |
| `t2.action_grants` | 5 | 5 |
| `public.purchase_orders` | 338 | 338 |
| `public.purchase_order_items` | 578 | 578 |
| `public.routes` | 494 | 494 |
| `public.route_lines` | 873 | 873 |

Los conteos T1 iguales son una evidencia puntual de no incorporación/carga masiva durante el cambio; no constituyen garantía de ausencia de actividad comercial concurrente.

**Funciones Edge:** `t2-inventory-pilot` no está desplegada; `t2-permissions` continúa activa en versión 3, sin modificaciones originadas por A1.

**Advisors Supabase:** `rls_enabled_no_policy` INFO aumentó de 14 a 23 (**+9 esperadas por fail-closed en tablas privadas**). Permanecen advertencias preexistentes: dos `anon_security_definer_function_executable` ([guía](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)), 51 `authenticated_security_definer_function_executable` ([guía](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)) y protección contra contraseñas filtradas pendiente ([guía](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)). A1 no los modifica.

## 5. Salida de la intervención

**A1 cerrada técnicamente: PASS.** Solo esquema privado vacío, sin capacidades operativas ni integración comercial. No ejecutar SQL de rollback sin autorización nueva. Mantener PR #49 de integración como evidencia QA, no fusionar ciegamente con `development`.

**A2:** solo con autorización independiente para desplegar canary read-only, configurar allowlist QA y probar JWT 401/403/200 en entorno conectado.  
**A3:** exige scope sintético y grants por operación dentro de PostgreSQL, permisos/revocación y validación concurrente.  
**A4:** despacho comercial real pendiente de [SharePoint backlog #41](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/issues/41) y UAT.

El GO/NO-GO general se registra en [issue #45](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/issues/45).

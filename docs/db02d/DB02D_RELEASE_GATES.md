# DB-02-D | Registro de gates, firmas y criterios de aceptación

> **DB-02-J — P06/STAGING, REVISIÓN TI PENDIENTE (2026-11-20):** [Contrato de asignación/herencia/revocación](../db02j/DB02J_P06_PERMISSIONS_INHERITANCE_REVOCATION_TECH_CONTRACT.md) y [checklist para crear staging seguro](../db02j/DB02J_SUPABASE_STAGING_AUTHORIZATION_AND_HANDOFF.md) documentan los permisos T2, la herencia ya confirmada del Chofer y los modos de revocación **todavía no aprobados** por TI/Funcional. No se halló staging separado/branch autorizado en la cuenta Aveliza; no se crearon proyectos, aplicaron migraciones, migraron datos ni se cambiaron roles. **NO-GO** permanece vigente hasta aprobar entorno/costo, identidad/RLS y QA de JWT.

> **DB-02-I — SUBDECISIÓN P06 CONFIRMADA (2026-11-20):** [Herencia automática de permisos del Chofer](../db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md) desde C-001 a C-002 consecutiva del mismo camión, sin nueva concesión manual. El alcance exige solo facultades vigentes y apropiadas del Chofer; el mecanismo transaccional y el cambio/revocación de asignación de chofer son diseño de TI pendiente. **P06 sigue OPEN** para RLS/JWT, fuente real de permisos y aprobación de staging; el NO-GO se mantiene.

> **DB-02-H — P06 MODELO TÉCNICO PROPUESTO (2026-11-20):** [Administración de permisos T2](../db02h/DB02H_T2_PERMISSIONS_ADMIN_CONTRACT.md) propone acciones por cuenta+carga (`transfer.record`, `empty.record`, `return.release`, `departure.approve`) y concesión/revocación por Administrador, con la función Auxiliar mapeada a una cuenta existente. CI ficticia comprueba separación, alcance y revocación. **P06 NO se marca cerrado** sin decisión TI sobre asignaciones reales, gestión/bootstrapping, RLS/JWT y entorno staging; P02 mantiene elección funcional confirmada, NO-GO sin cambios.

> **DB-02-G — SUBDECISIÓN P02 CONFIRMADA (2026-11-20):** [Registrador digital Auxiliar o Chofer](../db02g/DB02G_P02_RECORDER_CONFIRMED_20261120.md), siempre con permiso por carga; cliente certifica físicamente, Auxiliar aprueba segunda salida por separado. No cerrar P02/P06 para implementación: faltan asignación de cuentas reales, fuente de facultades y RLS/JWT en staging. El estado sigue **NO-GO** para migraciones.

> **SUBDECISIÓN DB-02-F (2026-11-20):** [Habilitación directa](../db02f/DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md): Auxiliar y Administrador pueden decidir por evaluación propia, sin inspección separada o segundo aprobador. La decisión **no cierra P01/P06 ni autoriza migración**: faltan catálogo de condiciones, identidad técnica, facultades reales y pruebas de RLS en staging.

> **SUBDECISIÓN CONFIRMADA DB-02-F (2026-11-20):** [Auxiliar y Administrador revisan/habilitan devoluciones](../db02f/DB02F_RETURN_REVIEW_AUTHORITIES_CONFIRMED_20261120.md) sin nuevos roles; toda devolución empieza pendiente. El gate P01 conserva pendientes de catálogo/comportamiento comercial y kg; P06 conserva implementación segura de cuentas, permisos y RLS. No cerrar gates ni alterar NO-GO por una facultad funcional confirmada.

> **ACTUALIZACIÓN P01 — 2026-11-20:** [Confirmación cliente](../db02e/DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md): **cantidad de aves por producto**, además de jabas. Se cierra solamente ambigüedad de unidad. P01 permanece **OPEN** hasta catálogo de condición/disponibilidad, función de kg/merma y reconciliación productiva. P02/P06 continúan parcialmente resueltos. La autorización «continuemos y autorizo» permitió el siguiente ensayo aislado, **no** la creación de proyecto con costo ni SQL productivo. Estado NO-GO invariable.


> **AVANCE FUNCIONAL DB-02-E (2026-11-20):** [Respuestas del interlocutor](../db02e/DB02E_CLIENT_ANSWERS_20261120.md): saldos por **producto + jabas y cantidades**, separar **condición/procedencia** con efecto en disponibilidad comercial; traspasos registrables por **Auxiliar o Chofer** si facultados; **Administrador** gestiona permisos con roles existentes, sin roles nuevos. P01/P02/P06 contienen subdecisiones confirmadas en el manifiesto pero siguen **OPEN** por unidad de cantidad, verificación comercial de condición, registrador digital de vacío, y autorizaciones servidor/carga. El NO-GO se mantiene; la tabla histórica debajo debe leerse junto con esta adenda.


> **VALIDACIÓN FUNCIONAL CORTA ABIERTA — DB-02-E (2026-11-20):** [P01/P02/P06 — 4 decisiones concretas](../db02e/DB02E_P01_P02_P06_VALIDATION.md) pregunta por unidades del saldo, mezcla/procedencia, actor que registra traslado y certificación, y permisos por cuenta/acción/carga **sin añadir roles**. Estas preguntas **NO cierran** los gates P01/P02/P06 ni autorizan staging, migraciones o RLS operativo; `readiness-gates.json` conserva estado NO-GO.

**Fecha:** 2026-11-20. **Veredicto inicial:** **NO-GO** para crear staging, aplicar migraciones, activar escrituras o capturar pesadas reales. El trabajo de **documentación/preflight** sí puede continuar.  
**Fuente ejecutable de estado:** [`tools/db02d/readiness-gates.json`](../../tools/db02d/readiness-gates.json). Este documento explica la clasificación; modificar textos aquí **no aprueba gates**.

## 1. Diferenciar resultados, no mezclar PASSES

| Tipo de resultado | Se puede afirmar ahora | NO se puede afirmar |
|---|---|---|
| SQL QA local/CI | DB-02-A/B/C compila y pasa pruebas simuladas de movimientos, concurrencia, permisos y una corrección (GitHub Actions [44803654895](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44803654895)) | Que cuentas Supabase reales estén autorizadas o que un saldo real concilie |
| Reglas de negocio | Existe contrato aprobado de segundo viaje, traslado cantidades, certificación cliente de vacío y salida por Auxiliar; roles no cambian, offline backlog | Que rol actual del Auxiliar, saldo/producto/condición o corrección pos-salida estén definidos |
| Staging | Proyecto Supabase existente está activo con PostgreSQL 17 y sin branches dev; topología recomendada documentada | Que exista un staging independiente, su costo esté aprobado o sus secretos estén segregados |
| Productivo | Se auditó metadatos en solo lectura y mantuvimos `development` sin cambios | Que DB-02-A/B/C hayan sido migrados, que RLS operativa funcione, o que HW04/HW05 estén listos |

## 2. Gates específicos

| ID | Gate | Estado | Paso requerido |
|---|---|---|---|
| G01–G04 | Reglas funcionales principales | **CONFIRMADAS** | Conservar su fuente literal en revisión |
| G05 | CI A/B/C con datos ficticios | **PASS AISLADO** | No degradar ni confundir con QA de staging |
| P01 | Unidad y dimensiones del saldo, mezclas y cero lógico | **ABIERTO** | Operaciones/funcional aprueban matriz por producto |
| P02 | Quién es Auxiliar en cuentas actuales; quién transfiere/autoriza/corrige | **ABIERTO** | Cliente + TI aprueban personas/alcances; no publicar sus IDs |
| P03 | Corrección de valor/identidad y descendientes, día cerrado | **DOCUMENTADO PARCIAL** | Revisar F2-MOVEMENTS-01C §13 con responsables y aceptación de T2 |
| P04 | Transferencia cantidad corregida tras C-002 salida o saldo usado | **ABIERTO** | Definir bloqueo, solicitud de excepción y auditoría sin falsificar traslado |
| P05 | SharePoint versión/fecha, congelamiento, comprador provincia | **DOCUMENTADO PARCIAL** | Comercial y Data aprueban snapshot y tratamiento de cambios |
| P06 | Validación de permisos de servidor por cuenta activa + carga | **ABIERTO** | TI aprueba modelo real, no parámetro `p_actor` del navegador |
| P07 | Tipo y costo de staging, permisos y owner | **ABIERTO** | Aprobación TI/Data explícita antes de crear recursos |
| P08 | Proyecto de staging aislado, datos solo sintéticos | **ABIERTO** | Ref aislada y verificación de secretos/distinto proyecto |
| P09 | Migración nueva limpia con CLI, schema y RLS | **BORRADOR** | Esperar P01–P06; luego CLI y QA local/staging |
| P10 | Matriz RLS con cuentas QA reales del staging | **ABIERTO** | Ejecutar pruebas negativas y positivas por rol y carga |
| P11 | Plan de restauración/rollback probado | **ABIERTO** | Ensayo en staging aislado, no sobre datos T1 |
| P12 | HW04/HW05 para pesada real | **GATE FUTURO DE PESAJE** | No afecta planes documentales; impide pesadas físicas |
| P13 | Auditoría, retención, visibilidad por carga | **ABIERTO** | TI y operaciones aprueban eventos y retención |

Esta tabla refleja el manifiesto a fecha 2026-11-20. Su gate explícito **NO-GO** permanece hasta aprobar **todas** las dependencias aplicables a la fase a ejecutar.

## 3. Contrato formal de aprobación

Cada decisión necesita evidencia verificable con:
- **ID** de gate y resumen literal de la respuesta aceptada, sin inferencias.
- **Área responsable** (no solo «el equipo»), fecha de aprobación y enlace al ticket/minuta/commit/acta.
- Consecuencia en modelo/QA, test de aceptación positivo y negativo.
- Confirmación de impacto: stock, pesadas, merma, cobranzas, liquidación, historial, permisos y datos personales.
- **Firma/aprobación separada** para: (a) creación con costos de staging, (b) modelo de roles/capacidades, (c) migración en staging, (d) pesadas reales, (e) autorización de cutover final.

**No hacer:**
1. Cambiar `status` a `confirmed` porque la prueba QA pasó.
2. Usar un `administrator` genérico como reemplazo técnico de Auxiliar.
3. Marcar `P01` aprobado con las tres columnas ficticias `ubicación/producto/unidad`.
4. Usar `Estado_venta = Confirmado` como permiso de salida.
5. Tratar reconciliación de compensaciones DB02-C como un ledger definitivo.
6. Crear staging o branch Supabase sin autorización de facturación y aislamiento.
7. Omitir HW04/HW05 antes de registrar pesos reales.

## 4. Gates de aceptación de la futura implementación (propuestos)

| Caso | Test requerido | Relevancia |
|---|---|---|
| D-01 | Dos cargas distintas sobre misma unidad; solo segunda salida si primera regresó, transfirió saldo completo a un destino, certificación física y aprobación Auxiliar | Negocio |
| D-02 | C-001 con P y Q; Q remanente impide certificación de saldo registrado en cero | Saldo |
| D-03 | Traslado directo de jabas a C-002 no crea nueva pesada en ningún lugar | Evidencia |
| D-04 | T2→Fijo exige pesada real de descarga y no usa CONTROL para contabilizar | Evidencia / hardware |
| D-05 | `qa_viewer`, chofer ajeno o cuenta inactiva no pueden mover ni autorizar carga; IDs del cliente falsos no elevan permisos | Auth |
| D-06 | Corrección de kg/aves/jabas/envase anula y sustituye preservando descendientes y recalculando merma; no destruye originales | Corrección valor |
| D-07 | Corrección de identidad muestra descendientes, requiere anulación inversa autorizada y reconstrucción; no cascada autónoma | Corrección identidad |
| D-08 | Día cerrado exige autoridad superior. Sin mapeo real, caso debe fallar cerrado | Seguridad |
| D-09 | Reintento y dos solicitudes simultáneas: un débito/crédito por existencia sin doble disponibilidad ni saldo negativo | Concurrencia |
| D-10 | Corrección cantidad C-001→C-002 tras salida/cadena consumida no aplica compensación automática | Histórico |
| D-11 | Pedido SharePoint editable, Title duplicado, 6 cantidades independientes y cliente genérico provincia generan diagnóstico/snapshot, no unión silenciosa | Comercial |
| D-12 | Dos clientes comparten dirección; pesan/entregan por pedido separado | Comercial |
| D-13 | CONTROL repesa sin aprobar, liquidar, descontar o crear movimiento | Control |
| D-14 | Prueba de rollback en staging: suspende writes, preserva histórico ficticio, sigue disponible T1 aislado | Continuidad |
| D-15 | Simulación de error de pesada mientras HW04/HW05 no está listo: nunca persistir peso físico operativo | Hardware |

**Estos casos NO están implementados de extremo a extremo.** Un PASS DB02-C solo cubre algunos con mocks/QA y sin sus condiciones reales.

## 5. Próxima acción mínima y orden de decisiones

1. **Funcional/Operaciones**: P01 y P03/P04 — formulario de decisiones centrado en qué es el saldo y cómo corregir una cadena.
2. **Cliente/TI**: P02/P06 — nombrar cuentas actuales autorizadas sin ampliar enum.
3. **Comercial/Data**: P05 — referenciar pedidos de SharePoint de modo inmutable y provincia.
4. **TI/Data**: P07 — aprobar el costo y entorno B (proyecto separado) o C (branch) como staging; luego P08.
5. **Desarrollo/QA**: P09/P10/P11/P13 — nueva migración y RLS, pruebas JWT reales y rollback ensayado en entorno aprobado.

## 6. Control de cambios

- `tools/db02d/validate-readiness.cjs` valida el manifiesto y falla si alguien intenta declarar **GO** sin pruebas/firma o crear staging en metadatos sin autorización.
- `.github/workflows/t2-db02d-readiness.yml` corre solo Node + checks estáticos, **sin conectar Supabase**.
- La cadena de producción mantiene separación de responsabilidades: QA aislada no aprueba GO. Cualquier futura creación de un recurso o aplicación de migración requiere **nuevo incremento, responsable y aprobación explícita**.

**Resultado del incremento:** paquete de preflight **documentado**, no sistema T2 habilitado.

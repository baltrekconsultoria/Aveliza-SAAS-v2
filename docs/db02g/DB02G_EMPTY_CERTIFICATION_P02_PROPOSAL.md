# DB-02-G | P02 — Constancia digital de camión físicamente vacío

> **RESPUESTA FUNCIONAL RECIBIDA — 2026-11-20:** [Opción C confirmada](DB02G_P02_RECORDER_CONFIRMED_20261120.md): el **Auxiliar o el Chofer** puede registrar en Aveliza la certificación física del cliente, **si tiene permiso sobre la carga**. Esta respuesta sustituye la pregunta histórica de la sección 6; quedan pendientes identidad real, RLS y tratamiento técnico de corrección/duplicados. **No** concede autorización de salida ni exige nuevos roles.

**Fecha:** 2026-11-20, Perú.  
**Estado:** PROPUESTA TÉCNICA Y QA AISLADA; **P02 NO CERRADO**.  
**Origen funcional:** [DB-01.4-C: el propio cliente verifica físicamente que el camión quedó vacío](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md), [DB-02-E: Auxiliar o Chofer registra transferencias con permisos](../db02e/DB02E_CLIENT_ANSWERS_20261120.md), [DB-02-D: gates de liberación](../db02d/DB02D_RELEASE_GATES.md).

## 1. Tres responsabilidades que no deben confundirse

| Evidencia / acción | Responsable funcional confirmado | ¿Qué falta? |
|---|---|---|
| **Certificar físicamente** que el camión está vacío | **Cliente** | Forma concreta de dejar su declaración (nombre de contacto, marca verbal, firma o adjunto NO confirmados como obligatorios). |
| **Registrar digitalmente** en Aveliza la confirmación recibida | **Pendiente**: candidatos Auxiliar, Chofer o ambos, siempre con permiso asignado | Respuesta de cliente sobre quién captura este dato en la app. No inferirlo del permiso de registrar transferencias. |
| **Autorizar segunda salida** de la nueva carga C-002 | **Auxiliar** | Cuenta técnica, permisos reales y RLS/JWT para la acción. No se concede al Chofer solo por registrar el certificado. |

La persona del cliente que comprueba físicamente puede no tener acceso a Aveliza. Registrar «cliente certificó» no convierte al usuario de la app en *certificador físico*, ni implica que ese usuario pueda autorizar la salida.

## 2. Procedimiento funcional propuesto — sin doble firma artificial

1. C-001 consta como **retornada** y sus movimientos y saldos están registrados en servidor.
2. Cliente examina físicamente el camión y confirma que quedó vacío. Esta comprobación **no puede generarse automáticamente** desde un `SUM(saldo)=0`.
3. Un usuario habilitado para la carga registra esa confirmación, identificando la **carga original**, el **hecho declarado por el cliente**, la **persona del cliente o referencia representativa**, el **momento** y su propia cuenta de registrador. Una nota breve se propone como opcional; **no se obliga a firma, foto, escaneo ni pesada nueva** mientras no exista acuerdo específico.
4. Aveliza comprueba de modo **independiente** que el saldo lógico de todas las combinaciones **producto + condición + procedencia** tiene **0 jabas y 0 aves** y que hubo transferencia completa a un solo destino o retorno sin remanente. Si hay discrepancia, **bloquear salida** y corregir por proceso autorizado, nunca ajustar saldo automáticamente.
5. El **Auxiliar facultado** autoriza C-002 **separadamente**. Registrar la certificación del cliente no hace esa aprobación por sí solo.

Para reducir pasos, se propone colocar la acción «Registrar confirmación de vacío» en la vista de carga al retorno, y mostrar el estado **«Cliente certificó»**, **«Saldo conciliado»**, **«Salida aprobada»** como tres indicadores separados, sin agregar controles o formularios de aprobación no solicitados.

## 3. Contrato mínimo de datos (propuesta, NO SQL aprobado)

El borrador protegido [DB-02-A](../db02a/T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql) **ya contempla** una tabla `t2.empty_certifications` con `load_id`, `certifier_label`, `certified_at`, `recorded_by`, `recorded_at` y `note`:

- `load_id` corresponde siempre a **C-001** (la carga que acaba de retornar), no a C-002.
- `certifier_label` representa al **cliente que certificó físicamente**, sin asumir que es una cuenta Supabase. El texto exacto requerido y privacidad se revisarán con el cliente.
- `recorded_by` será la **cuenta autenticada** del usuario que registró en Aveliza, obtenida del servidor; la columna de DB-02-A es nullable por flexibilidad del diseño anterior, pero en el contrato de captura online debe exigir identificación válida. No se cambiará DDL por un supuesto aún no confirmado.
- `certified_at` será el momento declarado de la certificación; `recorded_at` el timestamp de servidor. Su discrepancia se audita, sin reescribir en secreto el momento físico.
- Certificación duplicada, revocación, corrección de testimonio y constancia tardía son asuntos **pendientes**; QA probará idempotencia del mismo registro para no generar eventos duplicados.

No escribir estos datos en producción desde el frontend mientras no exista identidad verificada, tabla privada con permisos revisados, idempotencia y proyecto de staging autorizado. **No crear firma de cliente obligatoria ni token de certificador por comodidad técnica.**

## 4. Reglas de seguridad mínimas (PT, para revisar con TI)

- El Administrador puede asignar permiso de captura digital por **cuenta, acción y carga**; el permiso puede revocarse.
- El sistema debe verificar al registrador con identidad de sesión **validada en servidor**, cuenta activa, carga asignada y permiso `empty.record`; no confiar en un `recorderId` enviado libremente desde el navegador.
- El cliente que certificó físicamente se identifica como **referencia de prueba**, no como el usuario que registró. No le concederemos un rol nuevo.
- Sin registros de confirmación física (por cliente), sin saldo físico conciliado, o sin aprobación Auxiliar: **NO segunda salida**.
- El Chofer que tenga permiso para registrar el certificado **no obtiene** permiso de salida. Un administrador no recibe permisos de salida automáticamente por tener poder para asignar autorizaciones.
- Si C-001 aún tiene alguna cantidad positiva por producto/condición/procedencia en jabas **o** aves, el registro humano no debe convertirse en una autorización de salida.
- Toda la primera versión es **online**: el frontend no declara «guardado» un certificado sin confirmación de servidor. Offline sigue backlog.

## 5. QA ficticia y matriz de aceptación

Archivo de lógica pura [`tools/db02g/empty-certification-qa.cjs`](../../tools/db02g/empty-certification-qa.cjs), pruebas [`empty-certification-qa.test.cjs`](../../tools/db02g/empty-certification-qa.test.cjs). **No toca Supabase ni base alguna**.

| Caso | Resultado requerido |
|---|---|
| G-01 | La carga retornó, saldo 0/0 y no existe confirmación cliente | No se declara verificación ni segunda salida |
| G-02 | Cliente confirmó físicamente; usuario con permiso vigente de captura registra | Constancia auditada una sola vez; la identidad física no se sustituye por registrador |
| G-03 | Misma solicitud y payload se repite | Se retorna el mismo registro; sin duplicados |
| G-04 | Misma clave con persona, carga o dato cambiado | Rechazar como payload incompatible |
| G-05 | El usuario tiene permiso de transferencia, pero no de captura de certificado | Rechazar |
| G-06 | Registrador/cuenta inactiva o permiso de otra carga | Rechazar |
| G-07 | Cliente confirma vacío, pero restan aves/jabas de algún producto | Bloquear aprobación de salida (sin modificar saldos) |
| G-08 | Saldo lógico cero y constancia cliente, pero falta autorización Auxiliar | Bloquear salida |
| G-09 | Auxiliar autoriza C-002 con demás condiciones y pruebas cumplidas | Elegibilidad simulada, sin salida física ni inserción real |
| G-10 | Registrar certificación sin crear movimiento, pesada ni CONTROL | No cambiar existencias |

**Importante:** el simulador QA usará un **conjunto configurable de registradores permitidos**, con candidatos Auxiliar, Chofer o ambos; sus resultados no definen el responsable funcional final.

## 6. Única decisión funcional faltante en P02

**¿Quién debe registrar en Aveliza que el cliente certificó físicamente el camión vacío?**
- **A:** Auxiliar.
- **B:** Chofer.
- **C:** **Auxiliar o Chofer**, según quién atienda la operación y tenga permiso.

La **propuesta PT es C**, para reducir esperas en campo sin ampliar roles. No se considerará confirmada hasta tu respuesta.

También queda pendiente TI sobre identificación de cuentas y alcance real de permisos (**P06**). **P02 y P06 siguen OPEN; NO-GO para staging no aprobado y migraciones**.

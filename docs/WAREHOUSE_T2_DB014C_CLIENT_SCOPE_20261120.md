# DB-01.4-C | Confirmaciones operativas: camión vacío, roles actuales y conectividad

> **DB-02-C (2026-11-20):** [Simulacro de permisos y correcciones](db02c/DB02C_AUTHORIZATION_CORRECTIONS_QA.md) verifica en PostgreSQL descartable que usuario/carga/acción deben coincidir, que un actor distinto aprueba la corrección y que una aprobación de salida no equivale a despacho físico. **Cinco roles actuales permanecen intactos**; los usuarios del test son falsos y las capacidades `TRANSFER_RECORD/CORRECTION_*/DEPARTURE_APPROVE` son **únicamente fixtures QA**. Offline sigue en backlog. No se eligió el usuario real que representa al Auxiliar.


> **DB-02-B POSTERIOR (2026-11-20):** [QA de transferencias y saldos](db02b/DB02B_TRANSACTIONS_RECONCILIATION_IDEMPOTENCY.md) superó pruebas de concurrencia e idempotencia en PostgreSQL desechable. Se respeta cliente certifica vacío, no nuevos roles y offline en backlog. El chequeo de elegibilidad de salida es **solo diagnóstico**, no una autorización del Auxiliar ni un permiso real de Supabase. Persisten los gates DB-02-C.


> **SIGUIENTE INCREMENTO DB-02-A (2026-11-20):** [Diseño SQL protegido y RLS deny-all](db02a/DB02A_SCHEMA_AND_SECURITY_DESIGN.md), [borrador no aplicable](db02a/T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql) y [pruebas aisladas](db02a/DB02A_TEST_PLAN.md). Se modelan 11 tablas candidatas en esquema `t2` privado, sin permisos ni políticas para usuarios, sin roles nuevos, sin saldos/merma ni escritura de DB. CI PostgreSQL 17 aislado **PASS**: https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44781461358 . No se aplicó migración real ni se modifica la decisión de mantener offline en backlog.


**Fecha:** 2026-11-20, Perú.  
**Fuente:** respuesta explícita del equipo del proyecto: «Sí el cliente mismo certifica qiue el camion este vacio descuida. No hay necesidad de ampliar msa roles de momento de los que ya existen, eltema de desconexión mantengamoslo en backlog». La cita se preserva en su sentido original; no presupone quién es la persona física, si tiene usuario Aveliza, ni qué rol técnico representa.

**Estado:** tres decisiones de alcance tomadas; los detalles de implementación y autorizaciones no quedan aprobados automáticamente. **NO se aplicó DDL, datos, RLS, grants, RPC ni configuración de Supabase, frontend o HW03/HW05.**  

**Antecedentes:** [DB-01.4-B saldos, estados, permisos](WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md), [DB-01.4-A modelo lógico](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md), [DB-01.2 segundo viaje](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md).

## 1. Decisiones comunicadas y alcance exacto

| Ref | Confirmación del proyecto | Consecuencia funcional inmediata | Límite, no inferir |
|---|---|---|---|
| **DB014C-01 — Cero físico** | **El propio cliente certifica que el camión quedó vacío.** | La evidencia de vaciado es **verificación humana/operativa**, no deducción automática únicamente por una suma SQL. | No asumir que se permite omitir el registro del retorno, traslado completo del remanente o aprobador de salida; tampoco que el cargo del certificador es necesariamente el Auxiliar, que posee credenciales o que puede liquidar. |
| **DB014C-02 — Roles** | **No ampliar roles más allá de los existentes por el momento.** | Mantener sin cambios `public.app_role`; no crear nuevos valores `auxiliar`, `pesador`, `supervisor_t2`, `auditor_control` ni inventar su equivalencia con roles actuales. | No significa «todos los authenticated pueden escribir» ni «driver/administrator pueden aprobar toda salida»; las acciones sensibles continúan limitadas hasta obtener identidad/autorización aplicable con roles actuales. |
| **DB014C-03 — Offline** | **Dejar desconexión/operación sin internet en backlog.** | El primer diseño transaccional de T2 se limita a **operación en línea** y confirmación del servidor. | No asumir persistencia offline, sincronización posterior o cola local confiable. Tampoco eliminar la necesidad de idempotencia para doble clic, timeout o reintento de solicitudes en línea. |

**Nota sobre evidencia:** el cliente decide que el vacío físico se **certifica manualmente**. La forma del certificado (actor autenticado, fecha, declaración y referencia a `id_carga`, adjunto, firma) es un **diseño PT por acordar**; no se afirma que el cliente utilice hoy esas herramientas.

## 2. Flujo de retorno a saldo cero (regla humana + controles de consistencia)

```text
C-001 retorna fisicamente
  -> movimiento(s) y remanente identificados
  -> saldo remanente (si existe) pasa ENTERO a un destino unico:
       Fijo (con pesada al descargar) O C-002 (cantidades sin nueva pesada)
  -> cliente comprueba fisicamente que el camion esta VACIO
  -> evento de "certificacion de vacio" propuesto (actor y momento por definir)
  -> validacion en servidor de que no queda remanente registrado sin resolver (PT)
  -> Auxiliar aprueba salida C-002, con id_carga NUEVO
  -> C-001 puede seguir pendiente de liquidacion
```

La **verificación humana** y la **conciliación de saldo registrado** son dos evidencias distintas. La primera no constituye saldo contable por sí misma; la segunda no demuestra por sí sola que el vehículo está físicamente vacío. Para preservar la regla DB-01.2, el flujo necesita ambas nociones antes de habilitar segunda salida. Si existe discrepancia entre ambas, detener y escalar; **no crear ajustes automáticos, merma ni CONTROL como solución silenciosa**.

### Ejemplos de aceptación (no tests ejecutados)

| Caso | Situación | Resultado conceptual esperado |
|---|---|---|
| VC-01 | C-001 retornó, remanente 20 jabas transferido íntegramente a C-002, cliente certifica vacío, Auxiliar aprueba | C-002 elegible y puede salir sin liquidar C-001 (sujeto a los demás controles). |
| VC-02 | C-001 retorna en cero físico, el cliente lo certifica, no hubo remanente | No crear pesada/transferencia ficticia de cero; guardar prueba humana y reconciliación según procedimiento por diseñar. |
| VC-03 | Cliente dice «vacío» pero C-001 aún presenta 5 jabas confirmadas disponibles | **Bloquear nueva salida** hasta resolver discrepancia; no cambiar saldo automático. |
| VC-04 | Saldo registrado cero, sin certificación humana de vacío | **No declarar vacío físico verificado** ni autorización automática; método formal de certificación pendiente. |
| VC-05 | C-001 vacío y certificado, pero C-002 no tiene aprobación del Auxiliar | **Bloquear** salida C-002. |
| VC-06 | Una misma unidad hace dos salidas con C-001 y C-002 | Distintos `id_carga`; saldo de C-001 no se duplica y su liquidación independiente puede continuar pendiente. |

## 3. Roles actuales conservados, permisos aún exigibles

### 3.1 Metadatos ya verificados por Supabase MCP (2026-11-20)

`public.profiles.role` tiene tipo `app_role` y únicamente estos valores:

`administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`.

`profiles.is_active` existe; `drivers.profile_id` y `driver_fleet_assignments` existen. Ninguna de estas tablas representa automáticamente el cargo de **Auxiliar T2** ni verifica la pertenencia a `id_carga`.

### 3.2 Separación de actor funcional y rol técnico (propuesta PT)

| Acción | Función de negocio conocida | Exigencia de seguridad para implementación |
|---|---|---|
| Certificar físicamente vehículo vacío | **Cliente, por declaración recibida** | Identificar quién lo certificó y quién lo registró digitalmente, si son personas distintas; fecha, carga y alcance. No autorizar salida por el simple hecho de certificar. |
| Aprobar nueva salida | **Auxiliar** (ya confirmado previamente) | La cuenta real del Auxiliar debe identificarse entre los usuarios/roles actuales o mediante autorización específica futura **sin cambiar el enum por ahora**. No asignar permiso al conjunto de administradores/choferes por suposición. |
| Registrar devolución/recolocación | **Chofer** | Debe tener identidad activa y acceso a su carga asignada; no autoriza salida. |
| Registrar transferencia C-001→C-002 | Persona de operación **no determinada** | Acción auditada, no concederla a todos por falta de rol nuevo. |
| Pesar ingreso a Fijo | Personal de sede **no determinado** | Captura física real bloqueada por HW04/HW05. |
| CONTROL | Auditoría, persona **no determinada** | Nunca afecta existencias, merma, liquidación, cobranza ni aprobación. |
| Corregir/anular después de salida | Autoridad superior **pendiente de identidad** | No habilitar por defecto. |

**Decisión concreta:** se descarta por ahora **ampliar el enum**. No se descarta la **autorización por acción y actor**; elegir implementación mínima con las credenciales existentes requiere identificar las cuentas responsables sin introducir un nuevo cargo. Hasta acordar el mapeo, los flujos sensibles **siguen bloqueados para ejecución productiva**.

**Cuidado:** utilizar `TO authenticated` sin predicado suficiente es un problema de autorización. RLS de tablas nuevas en esquema expuesto debe estar habilitado y solo se añadirán políticas/grants tras revisar identidades, pertenencia a carga y acciones. `user_metadata`/IDs de actor suministrados por navegador no acreditan autoridad.

## 4. Conectividad online para versión inicial; offline al backlog

### Contrato candidato mínimo online (PT)

- La app del chofer necesita conexión para **confirmar** movimientos/entregas/recolocaciones en Supabase; no se considera persistida una operación hasta confirmación del servidor.
- La UI puede indicar `ENVIANDO`, `CONFIRMADA` o `ERROR/REINTENTAR` (etiquetas PT); evitar «guardado» antes de la respuesta exitosa.
- Si no hay red, informar que **no se pudo registrar** y evitar simular saldo actualizado como confirmado. No prometer reenvío automático posterior ni usar localStorage como almacenamiento autoritativo.
- **Idempotencia online permanece obligatoria en diseño**: solicitudes duplicadas, pérdida de respuesta y doble clic no pueden ocasionar doble decremento. La política de UUID/TTL/locks sigue PT.
- La decisión de si el chofer debe detener la operación física en ausencia de red o usar un procedimiento manual fuera del sistema **no está descrita**: requiere instrucción del cliente, **no** se inventa como regla de negocio.

### Backlog explícito: DB-BL-OFFLINE-01

**Título:** Captura móvil sin internet y sincronización diferida de movimientos T2.  
**Estado:** **DEFERRED — no bloqueante para diseñar un primer flujo exclusivamente online**, pero sí bloqueante para cualquier promesa de operación offline segura.  
**Incluye para futuro:** detección de conectividad, cola cifrada por cuenta/dispositivo, expiración y revocación de sesión, idempotencia entre reinicios, resolución de conflictos de saldo, actualización de asignación de chofer/carga, orden causal de eventos, reconciliación, auditoría, borrado seguro y UX de pendientes.  
**Criterio de reapertura:** requerimiento explícito de operación sin señal en provincias/rutas o evidencia en piloto real.  
**Prohibido por ahora:** implementarlo ad hoc como cache local que rebaja saldo sin confirmación de servidor.

## 5. Estado de las preguntas DB-01.4-B

| ID previo | Estado actual | Razón |
|---|---|---|
| **BSP-P0-01 — granularidad del saldo** | **PENDIENTE** | Vacío físico certificado no define si la unidad de control es jabas, aves, kg, condición, clasificación u otra. |
| **BSP-P0-02 — quién certifica vacío físico** | **RESPONDIDA EN NIVEL DE RESPONSABILIDAD** | Lo certifica el propio cliente; actor individual, evidencia y registro digital aún por diseñar. |
| **BSP-P0-03 — roles** | **CERRADO EL ALCANCE (sin roles nuevos)** / permisos concretos **pendientes** | Se conservan `app_role` actuales; falta asignar cuentas y capacidades a Auxiliar/traslados/control/cierre. |
| **BSP-P0-04 — anulación/corrección** | **PENDIENTE** | No se modifica una decisión de negocio por mantener roles existentes. |
| **BSP-P0-05 — offline** | **MOVIDO A BACKLOG** | Primera versión solo en línea; no es un gate del diseño online. |

**Resultado:** disminuyen los bloqueantes de alcance, pero DB-02 productivo sigue condicionado a granularidad del saldo, identidad y autorización efectiva, ciclo de correcciones, fuente de pedidos externos, fórmula de liquidación, entorno de pruebas aislado y seguridad. La decisión de cero manual **no debe usarse para aprobar escrituras o salida sin reconciliación verificable**.

## 6. Próximos pasos y límites

**Aprobado para planificar:** DB-02-A de **diseño de migraciones en repositorio** (sin ejecutar), suponiendo online-only, roles actuales, evento de certificación manual y una sola ubicación de destino. Mantener los campos semánticamente abiertos como tales; no decidir PK/enum/políticas por comodidad. Antes de ejecutar migraciones en staging, definir unidad de saldo, mecanismo de autorización con cuentas reales y política de corrección que evite duplicación.

**No autorizado:** aplicar migración al Supabase real, abrir accesos con políticas generales, crear nuevos roles o grants, capturar pesos físicos productivos, inventar autorización Auxiliar, migrar T1, modificar HW03/HW05, desplegar Hostinger.

Fuentes Supabase: https://supabase.com/docs/guides/database/postgres/row-level-security ; documentación T2 citada en cabecera. Todos los hechos de roles provienen de metadatos consultados previamente con Supabase MCP, no de datos personales.

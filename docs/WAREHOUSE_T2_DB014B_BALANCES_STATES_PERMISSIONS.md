# DB-01.4-B | Reglas de saldos, estados y permisos de T2

> **ACTUALIZACIÓN DB-01.4-C (2026-11-20):** [WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md](WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md) incorpora tres decisiones posteriores: **el cliente certifica manualmente el vacío del camión**, **no se amplían los cinco roles existentes** y **offline se difiere a backlog** (`DB-BL-OFFLINE-01`). Por tanto, `BSP-P0-02` queda respondida para el responsable de certificar (no para evidencia o cuenta digital), `BSP-P0-03` cierra alcance de roles pero NO mapeo de Auxiliar/autorizaciones y `BSP-P0-05` deja de ser bloqueante de diseño **online-only**. El resto de preguntas y tabla posterior se conserva históricamente; no reemplazar certificación física con saldo SQL ni abrir RLS general.


**Fecha:** 2026-11-20 (Perú).  
**Estado:** **CONTRATO CONCEPTUAL PROPUESTO / SUJETO A VALIDACIÓN FUNCIONAL Y DE TI**. No se ha aprobado SQL, ledger, migración, RLS, nuevas funciones o escrituras operativas.  
**Predecesor:** [DB-01.4-A — modelo lógico preliminar](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md).  
**Fuentes funcionales:** [DB-01.2 — segundo viaje](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md), [DB-01.3 — transferencia T2→T2 sin pesada](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md), [DB-01.3 — devoluciones y provincia](WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md), [decisiones DB-01.1](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md), [R2.1](WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md), [conciliación del 27/10](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md).

> **Convención:** **CF** = decisión confirmada por cliente/proyecto; **DG** = descrito en guía funcional; **PT** = propuesta técnica para discutir, no ratificada; **PV** = requiere validación. Toda transición, identidad interna, autorización, query y mecanismo de bloqueo de esta propuesta es PT salvo indicación CF explícita. Las tablas T2 descritas en DB-01.4-A no existen aún.

## 1. Alcance y precauciones de modelado

La persistencia T2 deberá explicar **existencias a partir de movimientos reales**, sin inventar pesadas ni deducir saldo exclusivamente a partir de la última pantalla del HMI. Una lectura de balanza y un saldo no son equivalentes.

**CF ya vigentes:**
1. Una nueva salida tiene un `id_carga` distinto, aunque pertenezca al mismo camión y el viaje anterior continúe sin liquidar.
2. Para permitir segunda salida de la misma unidad, la carga anterior **retornó** y **todo su saldo** fue transferido, registrado y no duplicado en **un único destino final: Fijo o la nueva carga**. El Auxiliar aprueba la segunda salida. No se exige liquidar antes C-001.
3. Transferencia directa C-001→C-002: **registrar cantidades**, sin nueva pesada obligatoria. Descarga física en sede/Fijo: **sí se pesa**.
4. El chofer registra desde el celular cantidades recolocadas de producto devuelto, sin imponer nueva pesada; el remanente que descarga en sede sí se pesa. Ejemplo: 20 jabas retornadas de cliente → 10 al cliente A + 5 al B + 5 a sede.
5. Una salida ordinaria destinada a cliente/pedido no se divide; cada pedido conserva pesada y entrega propias incluso en una parada/dirección compartida. En provincia se descuenta de la carga asociada al **cliente genérico**, pero el detalle comercial definitivo sigue PV.
6. CONTROL es **repesada de auditoría sin afectar stock, merma, liquidación, cobranza ni aprobación**. Cross-dock directo T1→T2 utiliza **una** pesada operativa para un movimiento, mientras el paso por Fijo requiere pesadas diferentes de entrada/salida.
7. Una devolución desde cliente puede existir sin pesada en cliente; las recolocaciones posteriores son movimientos distintos. Una variación simple de peso comparable es final−inicial, con pérdida negativa; ecuación general de liquidación y mortandad PV.

## 2. Contrato de saldos (PT): identificar la misma mercancía sin falsear cantidades

### 2.1 Dimensiones candidatas de una línea de saldo

| Dimensión | Justificación | Estado |
|---|---|---|
| `ubicacion_id` / `id_carga` / Fijo concreto | Sin origen y destino inequívocos no se demuestra transferencia | **CF de identidad física**, representación **PT** |
| Producto `product_id` de catálogo canónico cuando válido + snapshot | Distinguir productos y proteger historia ante cambios de catálogo | **PT**, equivalencia del catálogo T1↔T2 **PV** |
| Clasificación/dimensión (p. ej., categorías T1), condición sanitaria/calidad | Evitar mezclar unidades operativamente no equivalentes o devoluciones con calidad distinta | **PV de lista de categorías**, granularidad **PT** |
| Cantidad numérica + **unidad explícita** (jabas, aves u otra) | El chofer registra cantidades; no se pueden sumar unidades distintas | **CF** cantidades móviles, unidades canónicas **PV** |
| Kg **medidos** + fuente, balanza y fecha de medición cuando existan | Solo una pesada real confirma peso medido | **CF separación evidencia/peso**, estructura **PT** |
| Procedencia (pedido/devolución/lote conocido, agrupado o desconocido) | Las devoluciones mezcladas pueden perder trazabilidad individual | **DG**, política para lote mixto **PV** |
| Referencia a movimiento confirmado, corrección, actor y tiempo | Reconstrucción, auditoría e idempotencia | **PT**, formato/retención **PV** |
| Estado de confirmación/sincronización | El celular puede tener operaciones no recibidas por servidor | **PT**, política offline **PV** |

**Regla conservadora PT:** mantener vistas de saldos separados por **producto + clasificación/condición (si aplica) + unidad + procedencia conservable + ubicación**. El uso real de cada componente será validado por negocio; **no congelar esta clave como PK o índice** antes de la revisión. Un artículo con nombre parecido pero distinto producto no se fusiona. Tampoco se compensan déficits de producto P con sobrantes de Q ni jabas con aves.

### 2.2 Derivación matemática conceptual sin inventar peso

Para una misma dimensión comparable `(ubicación, producto, condición, unidad, procedencia aplicable)`:

```text
saldo_confirmado = sum(entradas_confirmadas)
                 - sum(salidas_confirmadas)
                 + ajustes_compensatorios_autorizados_si_el_negocio_los_define
```

`saldo_confirmado >= 0` es una **guarda técnica propuesta**, no una decisión de tolerancia de negocio. No aceptar `CONTROL`, draft, error o envío offline sin confirmación como movimiento que aumente/disminuya saldo confirmado.

**Los kg son otra magnitud**: solo convertir cantidades a kg con política de conversión validada, diferenciando claramente `peso_medido` de `peso_inferido`, sin presentar ninguna estimación como captura de balanza. Si hay movimiento de jabas sin peso, el atributo de **peso medido en ese movimiento** debe estar ausente, no `0`, y no se utiliza para merma sin base comparable.

**No hay ledger implementado:** esta fórmula es un criterio futuro de reconciliación. No define aún tablas, agregados materializados, ajustes autorizados ni transacciones.

### 2.3 ¿Cuándo puede certificarse «saldo completamente transferido»?

**CF:** al autorizar C-002, la carga anterior ya debe haber retornado y su **remanente completo** debe haber ido a un solo destino Fijo **o** C-002, registrado sin duplicidad.

**PT — predicado conceptual:**

```text
C001_saldo_transferido_completo :=
    C001.retorno_confirmado
    AND destino_remanente_unico in {Fijo_ubicacion_concreta, C002_nueva_carga}
    AND para_cada_linea_material:
           saldo_pendiente_confirmado_en_C001 == 0
    AND no_hay_movimientos_pendientes_offline_o_en_conflicto
    AND existen_movimientos_y_evidencias_requeridas_confirmados
    AND no_se_detecto_doble_disponibilidad_en_origen_y_destino
```

**NO sustituye una definición funcional de «cero»**. Para `C-001` que retorna realmente vacía: registrar/validar retorno y **cero físico verificado** (procedimiento y autoridad **PV**) sin fabricar transferencia de 0 unidades ni pesada ficticia.

**No confundir:** saldo cero != liquidación finalizada; CONTROL != certificación de saldo; mismo vehículo != misma carga; registrar jabas no implica medir kg. La salida C-002 requiere además autorización específica del Auxiliar y demás controles comerciales vigentes.

### 2.4 Ejemplos de conservación y conciliación (PT)

| Escenario (ficticio) | Operación | Resultado conceptual esperado |
|---|---|---|
| C-001 retorna con 20 jabas P y 5 jabas Q | Transferir 20 P + 5 Q a C-002 con movimientos registrados | 0 P y 0 Q disponibles en C-001; 20 P y 5 Q disponibles en C-002; **sin nueva pesada T2→T2** |
| C-001 retorna con 20 P, 5 Q | Transferir solamente 20 P | No certificar saldo cero: Q sigue en C-001, aunque una suma de kg arbitraria diera 0 |
| C-001 retorna con 20 P | Descargar a Fijo | Egreso de C-001 e ingreso de una **ubicación Fijo concreta**, con pesada al descargar; no duplicar crédito |
| C-001 retorna con 20 P | 10 P a Fijo y 10 P a C-002 | No cumple **destino final único**; no habilitar nueva salida |
| C-001 retorna con 0 P y 0 Q | Cero validado explícitamente | No crear movimiento de 0 ni presuponer aprobación de liquidación |
| Cliente devuelve 20 jabas | Chofer recoloca 10, 5 y regresa 5 a sede | 20→10→5→0 jabas; última descarga pesada en sede; no atribuir peso medido al reparto en ruta |
| C-001 tiene 20 jabas y dos dispositivos envían simultáneamente traslado de 20 | Conflicto de consumo del mismo disponible | Un único efecto aceptado; segundo debe rechazarse o devolverse resultado de operación idempotente |

**Discrepancia de pesada de sede:** si el producto devuelto ha variado de peso, **NO corregir jabas, crear merma automática ni cambiar masa histórica** para forzar una igualdad. Requiere proceso de revisión y liquidación PV.

## 3. Estados: separar hechos, tareas y liquidación (PT; no ENUM productivo)

**Hallazgo principal:** una sola columna `status` de carga no puede representar sin ambigüedad «retornó físicamente», «saldo conciliado», «liquidación pendiente» y «segunda salida autorizada». Estos hechos son distintos. Por tanto, **proponemos modelar estados en dimensiones paralelas**, con eventos fechados e identidad de actor.

| Dimensión candidata | Estados/etapas ilustrativos | Qué evidencia los cambia | Estado de aprobación |
|---|---|---|---|
| Ciclo de carga `load` | `PREPARANDO` → `EN_CARGA` → `LISTA_PARA_SALIR` → `SALIDA_AUTORIZADA` → `EN_RUTA` → `RETORNADA` → `CERRADA` | Creación, carga, decisión Auxiliar, salida efectiva, retorno y cierre | `EN CARGA` y cierre por liquidación provienen de guía **CF**; resto secuencia **PT** |
| Reconciliación del remanente | `NO_EVALUADO`, `PENDIENTE`, `EN_REUBICACION`, `SALDO_CERO_VERIFICADO`, `DISCREPANCIA` | Movimientos confirmados, evidencias, verificación de cero | Todos valores **PT** |
| Liquidación | `PENDIENTE`, `EN_REVISION`, `APROBADA` (y posibles excepciones) | Aprobación de liquidación por actor por definir | Liquidación distinta de retorno y salida siguiente **CF**; estados **PT** |
| Movimiento de inventario | `BORRADOR`, `PENDIENTE_CONFIRMACION`, `CONFIRMADO`, `ANULACION_SOLICITADA`, `REVERTIDO` | Registro en servidor y control de excepciones | **PT**; autorización de reversión **PV** |
| Operación desde celular | `LOCAL_PENDIENTE`, `ENVIADA`, `CONFIRMADA_POR_SERVIDOR`, `CONFLICTO` | Entrega por red y respuesta autoritativa | **PT**; capacidad offline no definida |

No fijar el campo `CERRADA` antes de acordar si representa cierre por **liquidación aprobada** y/o bloqueo de escrituras. La misma carga C-001 **puede** estar `RETORNADA`, `SALDO_CERO_VERIFICADO` y `LIQUIDACION_PENDIENTE` simultáneamente, y ser elegible como antecedente para la salida C-002.

### 3.1 Regla de autorización de segunda salida (CF condición; PT implementación)

```text
AutorizarSalida(C002, actorAuxiliar):
  comprobar C002.id_carga != C001.id_carga
  comprobar anterior C001 efectivamente RETORNADA
  comprobar saldo final C001 transferido 100% a un destino único
  comprobar transferencias registradas/confimadas y no duplicadas
  comprobar actor identificado como Auxiliar con capacidad vigente (identidad/mapeo PV)
  comprobar otros gates comerciales y operativos vigentes (PV)
  registrar aprobación inmutable y versión de la carga
  habilitar salida efectiva de C002 cuando corresponda
```

- La aprobación **no** es la salida física misma; requiere evento separado para evitar que un clic implique una partida no ocurrida.
- Revalidar bajo concurrencia al momento de salida, no confiar solo en una aprobación visual vieja (PT).
- Si otro movimiento altera el saldo de C-001 entre la verificación y la salida C-002, **revocar elegibilidad/revalidar** (PT).
- `C001.liquidacion_aprobada` **no es precondición**.

### 3.2 Transiciones expresamente no autorizadas (PT)

| Intento | Respuesta segura |
|---|---|
| Salir C-002 mientras C-001 no retornó | Bloquear |
| Salir con parte del saldo C-001 aún disponible o en transferencia no confirmada | Bloquear |
| Transferir remanente de C-001 mitad a Fijo y mitad a C-002 | Bloquear según destino exclusivo |
| Autorizar salida por CONTROL o por un usuario que solo es chofer/qa_viewer | Bloquear; solo Auxiliar **funcional** aprueba, mapeo técnico aún PV |
| Borrar/anular sin rastreo una pesada operativa usada en saldo | Bloquear; requerir corrección auditada con permiso específico PV |
| Liquidar C-001 solo por haber quedado en cero | No hacerlo automáticamente |
| Modificar `id_carga` de un movimiento para que parezca otra salida | Bloquear modificación silenciosa |
| Crédito a C-002 sin débito a C-001 al terminar una transferencia | Rechazar efecto parcial o registrar contingencia reconciliable; estrategia PT |
| Reintento de celular no confirmado que altere saldo dos veces | Bloquear y usar identidad idempotente por operación, PT |

## 4. Personas y permisos: evidencia real y matriz de mínimos privilegios

### 4.1 Supabase real inspeccionado por MCP, únicamente metadatos (2026-11-20)

- `public.profiles(id uuid, role app_role, is_active bool)`.
- `app_role` contiene **exactamente** `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`. **No** existe `auxiliar`, `pesador`, `supervisor_t2` ni `auditor_control`.
- `public.drivers.profile_id` existe (nullable), así como `public.driver_fleet_assignments(driver_id, fleet_unit_id, start_date, end_date)`; estas asignaciones no acreditan por sí mismas vinculación a `id_carga` T2 o autorización de viajes/despacho.
- `public.fleet_units(id, plate, capacity_crates, max_payload_kg, vehicle_type)`, `products(id)`, `destinations(id)` y `origins(id)` existen, pero **no** se demostró que `destinations` sea catálogo de sedes Fijo T2 ni que `origins` sea equivalente a cámaras físicas. No imponer FKs sin mapping aprobado.
- RLS activado en `profiles`, `drivers`, `driver_fleet_assignments`, `fleet_units`, `products`, `destinations`, `origins`. Las políticas de tablas T1 usan `is_active_user()`, `current_user_role()` o `is_admin()` según entidad. **No hay grants de T2**; las políticas existentes no autorizan automáticamente operaciones nuevas.
- No se identificó tabla `public.warehouse_t2_*` en la auditoría de DB-01.4-A; este incremento **no crea** ninguna.

### 4.2 Matriz funcional de autorización — sin confundir cargo con rol técnico

| Acción T2 | Responsable confirmado por negocio | Capacidad técnica candidata (PT) | Límite y aprobación pendiente |
|---|---|---|---|
| Ver cargas/saldo propio | Chofer ve devoluciones disponibles en celular **CF** | `t2.load.read.assigned` | Solo cargas asignadas; visibilidad otros roles **PV** |
| Registrar entrega/devolución/recolocación desde celular | Chofer **CF** para cantidades recolocadas y devoluciones descritas | `t2.movement.record.assigned` | Vínculo chofer ↔ `id_carga` actual y permisos por estado; captura real de cliente PV |
| Preparar una carga nueva | Responsable **PV** | `t2.load.prepare` | No asumir Auxiliar por ser quien autoriza salida |
| Registrar transferencia directa C-001→C-002 | Responsable **PV** | `t2.transfer.record` | Identidad, ubicación destino, confirmación y corrección por definir |
| Pesar remanente al descargar en sede | Personal de sede/pesaje, rol **PV** | `t2.weighing.record.physical` | Fuera de operación REAL hasta HW04/HW05; auditoría independiente |
| Registrar retorno físico y certificar saldo cero | Responsables **PV** | `t2.return.confirm`, `t2.balance.verify_zero` | Son hechos distintos; no inferir ambos de que el chofer pulse «retorné» |
| Autorizar salida `id_carga` | **Auxiliar CF** | `t2.departure.approve` | Actor autenticado, habilitado y asignado; NO mapear a rol actual sin decisión |
| Registrar salida efectiva | Responsable **PV** | `t2.departure.record` | Separar aprobación vs hecho físico |
| Ejecutar CONTROL | Personal de auditoría **PV** | `t2.control.record` | No registrar movimiento ni aprobar salida |
| Solicitar anulación / corregir | Operador antes de salida según guía; autoridad superior después de salida/recepción en peladero **CF de umbral** | `t2.movement.request_correction`, `t2.correction.approve` | Rol superior exacto y restitución de saldo **PV** |
| Aprobar liquidación/cierre | Responsable **PV** | `t2.settlement.approve` | No equiparar Auxiliar automáticamente |
| Ver documentación QA | `qa_viewer` para RPC QA existentes | `t2.qa.read_context` | No ampliar QA como permiso de escritura |

**Ninguna capacidad `t2.*` existe hoy**: son nombres propuestos para una matriz independiente o un modelo de capacidades, no valores del enum `app_role`.

### 4.3 Reglas de seguridad para DB-02 (PT / revisión TI)

1. **Denegar escrituras por defecto**; separar funciones de capturar, transferir, autorizar, corregir, liquidar y auditar CONTROL.
2. **Nunca** interpretar `authenticated` como suficiente para autorizar un movimiento/otra carga. Exigir `auth.uid()` válido, cuenta activa y capacidad asignada al usuario/objeto/estado. Nunca confiar en `role`, `actor_id` o `load_id` que el navegador afirme sin validación.
3. Preservar RLS para cualquier tabla en `public` expuesta; `GRANT` preciso y políticas por acción + dueño/asignación + estado y rol. No crear `SECURITY DEFINER` en esquema expuesto para evitar eludir RLS; preferir `SECURITY INVOKER` cuando la operación lo permita y revisar rutas transaccionales privilegiadas por excepción.
4. No usar `raw_user_meta_data` / `user_metadata` como autoridad. Usar datos servidor controlados, verificar permisos en cada operación sensible (JWT claims pueden ser obsoletos).
5. Asociación `chofer↔carga` deberá usar fuente y vigencia confiables; la tabla `driver_fleet_assignments` actual asigna flota, **no** demuestra que el chofer actual es responsable de una carga C-002.
6. Respetar **mínimo privilegio**: `qa_viewer` no puede escribir, CONTROL no puede aprobar, chofer no aprueba salida por el mero hecho de registrar cantidades y administradores no reciben permisos T2 ilimitados por inferencia sin revisión TI/negocio.
7. Cada movimiento que afecta saldo debe dejar actor, timestamp real, origen/destino, operación e idempotencia (PT). Anulación/compensación con identidad y motivo explícitos; no DELETE físico ni cambio silencioso de origen.
8. Evitar que desconexión celular falsee saldos o permisos. Los movimientos offline **no son movimientos confirmados del servidor**: al sincronizar se comprueban asignación, idempotencia y disponibilidad; en conflicto, rechazar/solicitar resolución, no sobrescribir.
9. Revalidar **consistencia transaccional** del saldo y aprobación a salida bajo concurrencia (dos choferes, dos cargas, reintentos). No basarse en una consulta preliminar cacheada de UI.

## 5. Casos de aceptación documentales (PT; NO ejecutados contra una BD)

| ID | Caso | Resultado esperado |
|---|---|---|
| BSP-01 | C-001 retorna con P=20 jabas, Q=5 jabas; solo se traslada P | No certificar cero ni permitir C-002 por Q pendiente |
| BSP-02 | C-001 retorna con P=20; se transfiere todo a C-002 por cantidades, sin pesada | Origen 0 P, destino +20 P, una sola operación confirmada; no peso medido ficticio |
| BSP-03 | C-001 retorna y se descarga a Fijo en sede | Exigir evidencia de pesada física (cuando HW real esté autorizado); Fijo concreto |
| BSP-04 | C-001 retorna con cero real y sin remanente | Registrar verificación de cero; no crear pesada o transferencia de 0 |
| BSP-05 | C-001 retorna, 10 P a Fijo y 10 P a C-002 | Rechazar como destino final dual |
| BSP-06 | Aprobación Auxiliar a C-002 mientras C-001 está en ruta | Denegar |
| BSP-07 | C-001 retornada, saldo cero verificado, no liquidada; Auxiliar aprueba C-002 | Permitir elegibilidad y autorización sin exigir liquidación C-001 |
| BSP-08 | Usuario con `driver` intenta autorizar salida | Denegar salvo concesión explícita *distinta* de su rol `driver` como Auxiliar aprobador, que requiere validación |
| BSP-09 | `qa_viewer` intenta registrar transferencia o CONTROL operativo | Denegar |
| BSP-10 | Chofer A intenta modificar carga asignada a chofer B | Denegar salvo autorización auditada específica |
| BSP-11 | CONTROL repesa 19 kg frente a pesada operativa 20 | Solo evento de auditoría; saldos/merma/liquidación/cobranza sin cambios |
| BSP-12 | Recolocación en celular de 10 jabas, reenvío por conexión intermitente | Un solo débito confirmado; hasta respuesta del servidor queda estado local pendiente |
| BSP-13 | Dos clientes diferentes en misma dirección reciben dos pedidos | No fusionar pesadas/entregas por ubicación postal |
| BSP-14 | Dos transferencias simultáneas intentan gastar las mismas 20 jabas | Solo una puede consumirse; otra conflicto, sin saldo negativo ni doble crédito |
| BSP-15 | Tras cierre/liquidación se solicita corregir pesada histórica | No borrar; requerir permiso y mecanismo de excepción PV antes de aplicar |
| BSP-16 | Producto P 20 jabas + producto Q 5 aves | No certificar saldo con SUM global de 25 unidades heterogéneas |
| BSP-17 | Provincia con cliente genérico vende 5 jabas | Descontar la carga asignada, sin inventar documento comercial o pesar de nuevo por defecto |
| BSP-18 | Diferencia física de peso al descargar en sede | No modificar automáticamente la cantidad de jabas ni merma; revisión PV |

## 6. Decisiones bloqueantes y pasos siguientes

**Funcionales P0 prioritarias:**
- **BSP-P0-01 Granularidad de saldo:** ¿qué constituye «producto disponible completo» y «cero» cuando hay mezcla, dimensiones, jabas, aves, kg y mortandad? ¿Cuál es unidad de control primaria por producto? Las jabas observadas no demuestran que todo producto use esa magnitud.
- **BSP-P0-02 Verificación del retorno/0:** ¿quién certifica el retorno físico y saldo cero cuando no hay descarga en sede porque se recolocó todo? ¿Se requiere revisión presencial o declaración del chofer y reconciliación del Auxiliar?
- **BSP-P0-03 Identidad del Auxiliar:** qué usuario/cargo real hace aprobación, cómo recibe permiso T2 y si puede delegar; debe quedar separado del rol vigente `app_role`. ¿Qué usuarios pueden transferir, anular y liquidar?
- **BSP-P0-04 Corrección/anulación de movimiento ya consumido:** mecanismo de reversión y autorización tras salida/recepción; qué pasa si C-002 ya partió y se invalida transferencia anterior.
- **BSP-P0-05 Sincronización celular:** ¿se requiere operar y registrar devoluciones/recolocaciones sin internet? Si sí, reglas de conflicto y cuánto tiempo pueden existir pendientes sin certificación central.

**Decisiones de integración/seguridad:**
- Catálogo de Fijo (ubicación concreta), enlace validado flota T2 y chofer↔carga.
- Claves de pedidos de Venta en SharePoint, cliente genérico provincial, autorizaciones comerciales y edición histórica.
- Política de merma/mortandad, liquidación y cierre; interpretación consistente de CRG-03; peso verdadero vs cantidad.
- Entorno de staging aislado, permisos RLS, técnica de concurrencia/idempotencia, visibilidad de datos personales y auditoría.
- HW04 (calidad/signo/bruto/neto del indicador) y HW05-C/D antes de **cualquier captura real productiva**.

**Gate:** DB-01.4-B deja una matriz **revisable** y pruebas documentales. **No es aprobación de los estados propuestos, de roles `t2.*`, de una política de saldo por producto ni autorización de aplicar DB-02 al Supabase real.** Se pueden preparar esquemas y contratos SQL *borrador* solo en un repositorio/rama de investigación y después testear en un entorno aislado aprobado; SQL operativo y nuevos roles/RPC siguen bloqueados hasta validación.

## 7. Fuentes y alcance de verificación

- Repositorio: DB-01.1/DB-01.2/DB-01.3/DB-01.4-A y documentos R2/reconciliación citados al inicio.
- MCP Supabase: `information_schema.columns` de `profiles`, `drivers`, `driver_fleet_assignments`, `fleet_units`, `products`, `origins`, `destinations`; `pg_enum` de `app_role`; `pg_policies` y `pg_class.relrowsecurity` para tablas relevantes. **Solo SELECT, sin leer datos personales de filas**.
- Documentación Supabase: https://supabase.com/docs/guides/database/postgres/row-level-security y changelog 2026-11-04 (CLI v3), 2026-11-16 (merge branches exige permiso production read-write). El presente incremento no utiliza CLI ni merge de ramas Supabase.
- No se modificó `development`, datos Supabase, esquema, RLS, RPC QA, frontend, Hostinger, Avicola5, HW03/HW05 ni balanzas.

**Resultado:** DB-01.4-B DOCUMENTADO / ESPERANDO VALIDACIÓN DE LAS DECISIONES P0 ANTES DE DB-02 OPERATIVO.

# AVELIZA T2 — F2-FB04: preparación para implementación

**Estado:** `READY FOR FUNCTIONAL DECISIONS` — documento de preparación. No autoriza cambios funcionales, persistencia, Supabase, inventario ni hardware.
**Rama:** `feat/phase2-t2-feedback04` · **Base:** `ee46ca50ca9e9644fe89e97a4ea9918e974da781` (FEEDBACK03)
**Referencia funcional vigente:** `docs/F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md`. El contrato `F2_MOVEMENTS_01C_CONTINUITY_CONTRACT.md` está `SUPERSEDED` y no se usa como criterio.

Leyenda de criterios: **CONFIRMADO** (regla funcional documentada), **PROPUESTO** (propuesta técnica), **PENDIENTE** (requiere respuesta del funcional).

## 1. Resultado de la línea base

| Control | Resultado |
| --- | --- |
| Preflight (rama, HEAD, árbol limpio, sin archivos protegidos en este worktree) | PASS |
| `npm ci` (lockfile sin cambios) | PASS — 553 paquetes; `npm audit` informa 19 vulnerabilidades preexistentes, no tratadas |
| Suites `*.qa.ts` existentes en `warehouseT2` | PASS 35/35 |
| Suite nueva `warehouseT2Fb04Baseline.qa.ts` | PASS |
| `npm run lint` (`tsc --noEmit`) | PASS |
| `npm run build` | PASS |
| `git diff --check` | PASS |

La referencia FEEDBACK03 cita 36 suites. Este worktree tiene 35 porque la 36.ª, `warehouseT2QaContinuityModel.qa.ts`, es un archivo histórico protegido que sigue sin seguimiento en el worktree original. No hay fallos nuevos ni preexistentes en las pruebas.

**Hallazgo de caracterización (comportamiento LEGACY, no criterio FB04):** el cierre de ticket exige solo **una** pesada válida (`some`), mientras que el registro de movimiento revalida **todas**. Un ticket mixto con una pesada válida y otra con cero jabas cierra, pero su movimiento se rechaza con `invalid_weighing` (prueba D2-12/D2-13). Esto condiciona cualquier decisión sobre tickets mixtos.

## 2. Matriz de impacto

| Capa | Solicitud A (contexto origen/destino) | Solicitud B (pesaje sin jabas) |
| --- | --- | --- |
| `types.ts` (captura) | Campo opcional de contexto | Discriminante de modo y contenedor |
| Elegibilidad de captura | Validar contexto si se exige | Rama de validación separada |
| Snapshot | Congelar contexto | Conservar modo y unidades |
| Ticket (asociar, cerrar) | Mostrar contexto por pesada | Cierre debe aceptar unidades |
| Movimiento (registrar) | Conservar contexto en `ticketSnapshot` | `validNumbers` debe aceptar unidades |
| Totales | Sin cambio | Separar unidades de `crateCount` |
| UI (HMI, modal, movimientos) | Selector y línea de contexto | Conmutador y etiquetas |
| Pruebas | Contexto presente/ausente, cross-dock | Rama de unidades, histórico `CRATED` |

## 3. Contratos existentes reutilizables

- `cloneWarehouseT2QaCaptureSnapshot` (congelado profundo de producto y contenedor).
- `validateWarehouseT2QaCaptureSnapshot`, que ya vuelve a validar una captura histórica.
- `detectWarehouseT2QaMovementDuplications` y las razones `capture_already_associated` / `capture_already_registered` / `ticket_already_registered`.
- `warehouseT2QaCrateTypes` (tara de catálogo) y `WarehouseT2ReceptionContext` / `WarehouseT2RouteContext` (T1, solo lectura, hoy sin enlace a capturas).
- `QaWeighing` (`id_pesada_origen`, origen y destino por pesada) en el modelo de trazabilidad paralelo. Su integración con el flujo HMI no está decidida.

## 4. Cambios de modelo recomendados (PROPUESTO)

Ninguno está implementado en esta etapa.

1. **Contexto logístico opcional en la captura** (A): tipo discriminado por clase de pesada, con procedencia explícita (`t1`, `qa_synthetic`, `user_entered`). Se congela en el snapshot.
2. **`weighingMode`** (B): `CRATED` por defecto (ausente equivale a `CRATED`) y `UNITS_NO_CRATE`.
3. **Validación en dos ramas** (B), despachada por modo. No usar `cantidadJabas = 0` como excepción global.
4. **Totales separados** (B): unidades sin jaba no se suman a `crateCount`.
5. **Función de presentación** de contexto (A) que devuelve "no registrado" ante ausencia y no deduce nada.

No se deben convertir `0` ni `null` en reglas operativas hasta conocer sus consecuencias. En particular, `avesPorJaba` y `avesTeoricas` en pesaje por unidades quedan **PENDIENTES**.

## 5. Estrategia de compatibilidad hacia atrás

- Campos nuevos opcionales; capturas, tickets y movimientos históricos no se migran ni se reescriben.
- Ausencia de modo equivale a `CRATED`; ausencia de contexto se muestra como "Contexto no registrado".
- La suite `warehouseT2Fb04Baseline.qa.ts` fija el comportamiento actual. Cualquier cambio en una aserción `LEGACY` exige decisión funcional explícita y su propia prueba nueva.
- Los controles de duplicados (`captureId`) no se relajan en esta etapa.

## 6. Riesgos de duplicados y doble contabilización

| Riesgo | Causa | Mitigación propuesta |
| --- | --- | --- |
| Cross-dock cuenta peso dos veces | Dos movimientos (salida T1 y entrada T2) con la misma pesada | RF-03/RF-04 exigen una sola pesada. Requiere excepción explícita y acotada a `captureId`; hoy `capture_already_registered` la bloquea. **No implementar sin decisión.** |
| Totales mezclan jabas y unidades | Sumar unidades sin jaba a `crateCount` | Totales separados |
| Aves muertas contadas como aves vivas | Sin categoría | Categoría descriptiva; efecto en merma/mortandad **PENDIENTE** (RF-14, RF-19) |
| Ticket mixto que cierra pero no registra | Cierre exige una sola pesada válida (hallazgo D2-12/13) | Alinear cierre y registro, o prohibir mezcla (**PENDIENTE**) |
| Asociación sin elegibilidad | El modelo de tickets no ejecuta la validación de captura | Mantener y documentar; la validación vive en la captura |
| Cambio posterior de relación | Reescribir contexto in situ | Evento de corrección que referencia al original (RF-08, RF-18) |

## 7. Escenarios QA

### 7.1 Matriz FB04-A (contexto origen/destino)

Hoy el origen y el destino existen solo en el movimiento QA (`originId`, `destinationId`). Ni la captura, ni el ticket, ni sus pesadas llevan relación logística propia (pruebas D4-05 a D4-08).

| Escenario | Datos que existen | Datos faltantes | Identificador de relación | Comportamiento actual | Comportamiento propuesto | Dependencia | Prueba necesaria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Recepción con origen conocido | Contexto T1 (proveedor, granja) en solo lectura | Enlace entre contexto T1 y captura | Ninguno; no existe | La captura no lo conserva | Contexto `RECEPTION` con origen y procedencia `t1` | **PENDIENTE** (P3: fuente del origen) | Captura con contexto congelado en snapshot |
| Recepción sin origen disponible | Nada | Origen | Ninguno | Sin diferencia | Mostrar "Origen no registrado"; no inventar | **PENDIENTE** (¿es obligatorio?) | `describe…` devuelve "no registrado" |
| Despacho hacia cliente | Clientes sintéticos del Tablero (`MOCK-PED-*`) | Relación real pedido/carga → pesada | Ninguno | Sin enlace | Destino `customer` elegido explícitamente, procedencia `qa_synthetic` | **PENDIENTE** (P2: origen del destino) | Destino cliente solo por elección explícita |
| Despacho hacia módulo | Ubicaciones QA del movimiento | Relación módulo → pesada | Ninguno | Solo en el movimiento | Destino `module` con etiqueta | **PENDIENTE** (P2) | Idem módulo |
| Cross-docking directo T1 → móvil T2 | Regla RF-04 (una sola pesada, CONFIRMADO) | Representación; cómo se identifica | `captureId` única | Flujos separados `RECEPTION`/`DISPATCH`; reutilizar `captureId` se rechaza | Clase `CROSS_DOCK` con origen y destino; etiqueta "Recepción - Despacho (cross-docking)" | **PENDIENTE** (P4) | Dos movimientos, una pesada, sin doble peso |
| Ticket con varias pesadas | Pesadas con snapshots propios | Si el contexto es por ticket o por pesada | `captureId` por pesada | Sin contexto | Contexto por pesada (WL-03 lo sugiere) | **PENDIENTE** (P1: granularidad) | Pesadas de un mismo ticket con contextos distintos |
| Cambio posterior de relación | Snapshots inmutables | Evento de corrección | `captureId` del original | No hay relación que cambiar | Corrección vinculada al original | RF-08/RF-18 CONFIRMADO; modelo **PROPUESTO** | El original permanece intacto |
| Snapshot histórico sin contexto | Capturas actuales | Contexto | — | Válido y completo | Seguir válido; mostrar "no registrado" | Ninguna | Snapshot legacy valida y se muestra sin contexto |
| Clientes sintéticos del Tablero sin vínculo con pesadas HMI | Tablero y HMI independientes | Vínculo | Ninguno | Sin vínculo | No asociar por nombre ni por índice | Ninguna (prohibición) | Prueba negativa de no asociación |

### 7.2 Matriz FB04-B (pesaje sin jabas)

El feedback propone ampliar **RF-20** («pesadas y registros manuales llevan aves y jabas, salvo merma calculada»): hoy la excepción solo cubre la merma calculada. El pesaje por unidades sin jabas sería una excepción nueva y requiere confirmación.

| Escenario | Estado del criterio | Comportamiento actual (LEGACY, probado) | Comportamiento propuesto | Prueba necesaria |
| --- | --- | --- | --- | --- |
| Pesaje tradicional con jabas | CONFIRMADO (RF-20) | Válido; tara de catálogo | Sin cambio | D1-01…D1-08 (existentes) |
| Aves sueltas sin jabas | PENDIENTE (propone ampliar RF-20) | `crate_count_invalid` | Modo `UNITS_NO_CRATE` | Captura por unidades acepta/rechaza según contrato |
| Recipiente adicional | PENDIENTE (¿existe tara?) | `container_missing` | Tara de recipiente solo si se confirma | Neto con y sin tara |
| Aves muertas | PENDIENTE | Sin categoría; no afectan merma | Categoría descriptiva; sin efecto en merma/inventario | Categoría no altera totales de vivas |
| Ticket solo de unidades | PENDIENTE | `ticket_not_closable` | Cierre acepta unidades | Cierre y registro de movimiento |
| Ticket mixto | PENDIENTE | Cierra pero el movimiento se rechaza (D2-12/13) | Prohibir o alinear cierre y registro | Mixto con ambas reglas |
| Totales de aves, jabas y kg | PROPUESTO | `crateCount` agregado | Unidades separadas de jabas | Totales con jabas, unidades y mixto |
| Captura con tara cero | PENDIENTE | Tara debe igualar la del catálogo (`tare_incoherent`) | Permitida solo en modo unidades | Tara 0 en ambos modos |
| Cantidad de aves inválida | CONFIRMADO en modo con jabas (`>0` entero finito) | `actual_birds_invalid` | Regla propia para unidades | 0, negativo, decimal, NaN, Infinity |
| Snapshot histórico | CONFIRMADO (no se reescribe) | Válido | Ausencia de modo = `CRATED` | Snapshot legacy intacto |
| Cierre y registro de movimientos | PROPUESTO | Revalida cada snapshot | Aceptar `UNITS_NO_CRATE` | Registro tras cierre |

## 8. Decisiones funcionales pendientes

1. **Granularidad (A):** ¿origen/destino por pesada o por ticket? ¿pueden convivir destinos distintos en un ticket?
2. **Fuente del destino «cliente o módulo»:** ¿elección manual o derivada de pedido/carga? Hoy no existe relación real.
3. **Origen de recepción:** ¿contexto T1 (solo lectura) o texto libre? ¿Obligatorio?
4. **Cross-docking:** ¿cómo lo identifica el operador (clase explícita o ruta configurada)? ¿Cómo se representa la pesada compartida entre dos movimientos?
5. **Pesaje sin jabas:** ¿qué se registra (unidades y kg, tara de recipiente)? ¿Categoría obligatoria («sueltas» o «muertas»)?
6. **Aves muertas:** ¿cuentan en el total de aves? ¿Disparan un evento de mortandad o solo se registran (RF-14, RF-19)?
7. **Ticket mixto:** ¿se permite mezclar pesadas con y sin jabas?
8. **Límites:** ¿hay máximo de unidades por pesada como el provisional de 10 jabas?

## 9. Orden recomendado de implementación

1. **Ya hecho:** línea base y caracterización (esta etapa).
2. **Sin decisión funcional:** presentación del contexto ausente («no registrado») y pruebas de no asociación por nombre. Pueden aprobarse como incremento aparte.
3. **Tras decisiones 5–8:** FB04-B contratos (`weighingMode`, validación en dos ramas, totales separados) y luego su interfaz.
4. **Tras decisiones 1–4:** FB04-A contrato de contexto y su interfaz.
5. **Al final:** cross-docking con `captureId` compartida, con excepción explícita y pruebas anti-duplicado.
6. Regresión completa; cada aserción `LEGACY` modificada debe llevar decisión y prueba nuevas.

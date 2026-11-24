# Aveliza Fase 2 — INT-03: contrato de inventario, reserva y movimientos físicos

**Fecha:** 24/11/2026  
**Estado:** CONTRATO PURO + QA SINTÉTICA / SIN MIGRACIÓN / SIN ESCRITURAS EN SUPABASE  
**Base:** INT-02 (`feat/f2-t2-int02-domain-contract-20261124`) + RF-21 a RF-31 y contrato B3-B MOCK (`docs/WAREHOUSE_T2_F2_B3B_SPEC.md`). El PR #36 de DB-02-N sigue independiente.

## 1. Objetivo y criterio de verdad

El objetivo es impedir dobles ingresos, dobles salidas y sobre-reservas al pasar de Compra/Recepción a Carga/Despacho/Devolución T2. **Un modelo coherente en memoria no es todavía transacción PostgreSQL ni autorización de usuario.** Las reglas del MOCK son referencias para invariantes y necesitan aprobación operativa para escribir sobre datos de clientes.

Una sola autoridad por magnitud:

| Magnitud | Autoridad futura | Efecto puro del incremento |
| --- | --- | --- |
| Compra planificada | Fuente T1 / compras | Contexto; **no** suma físico |
| Llegada de camión | Evento `ARRIVAL` identificado por origen | Contexto; **no** suma físico |
| Recepción aceptada | Evento `RECEIVE` con `receiptBusinessKey` único | **+ físico**, una sola vez |
| Traslado interno | `MOVE` de un bucket a otro, lote y producto compatibles | **- origen / + destino**, total físico conservado |
| Existencia física | Suma de recepciones y retornos aceptados menos salidas, traslados y ajustes acreditados | No se vuelve a decrementar cuando se reserva |
| Pendiente comercial | Demanda confirmada referenciada por ID externo | `RESERVE` lo reduce; `UNDO` antes de autorizar lo restaura; nunca se usa como existencia |
| Reserva activa | `RESERVE` y `AUTHORIZE` (hasta `DEPART`) | Reduce **disponible**, sin cambiar físico |
| Disponible reservable | `max(0, físico - reservado)` solo en ubicaciones elegibles | Temporal NO reservable por defecto, política provisional |
| Salida física | `DEPART` con reserva previamente autorizada | **- físico**, consume reserva sin volver a reducir pendiente |
| Devolución solicitada | `RETURN_REQUEST` | Evidencia; **sin ingreso** |
| Devolución recepcionada | `RETURN_ACCEPT` vinculado a salida y línea | **+ físico** en destino indicado, una vez. Por defecto solo TEMPORAL. |
| Ajuste autorizado | **No implementado en INT-03** | Requiere acción/grant diferente a DB-02-N, responsable, motivo, revisión y evidencia aprobados |

El núcleo puro está en `src/features/warehouseT2/operational/t2InventoryContract.ts`, con QA en `t2InventoryContract.qa.ts`. No se importa desde HMI, simulador R7, Edge Function ni frontend público.

## 2. Claves y unidades

Un `T2InventoryBucket` conserva **scope, ubicación, zona, lote, producto, variante, tamaño, sexo, condición, unidad, físico y versión**. Un `T2DemandBalance` conserva pedido/línea externos, identidad de producto, cantidad pendiente y versión. El vínculo lote → pedido **no se infiere**; una reserva requiere una selección de bucket por ID con identidad compatible.

**Unidades de cálculo interno, no equivalencias automáticas:**
- `UND`: aves, cantidades enteras.
- `JABAS`: cantidad entera de jabas.
- `KG_MILLI`: milésimas de kg (1,250 = 1.250 kg); **representación técnica provisional**, pendiente de precisión y redondeo funcional.
- Una referencia sin cantidad conocida queda fuera del ledger efectivo: no sustituir `null` por cero. La línea se bloquea o se expone como `UNKNOWN` desde adaptador de consulta futuro.
- No se mezclan `UND`, `JABAS` y `KG_MILLI` en una reserva ni se convierte cantidad nativa para alterar físico. `projectT2CrateEquivalent` es **proyección informativa** y solo convierte UND con revisión de densidad acreditada; JABAS conserva identidad nativa y KG no se convierte.
- Densidad: revisión, ámbito, origen PROGRAMMED/ACTUAL_LOAD/ACCREDITED_ADJUSTMENT, aves/jaba y evidencia obligatorias. El cambio de revisión debe invalidar una aceptación de sobrecarga en INT-04; INT-03 no autoriza sobrecarga.

## 3. Comandos probados como transición de estado pura

| Comando | Precondición crítica | Poscondición |
| --- | --- | --- |
| `ARRIVAL` | Referencia externa no duplicada, lote y bucket explícitos | Solo registro de llegada |
| `RECEIVE` | Llegada existe, ID de recepción por negocio único, versión vigente | Aumenta físico y genera recibo idempotente |
| `MOVE` | Mismo ámbito, lote, identidad/unidad, versiones y no mover reservas ajenas | Total conservado entre ubicaciones |
| `RESERVE` | Batch no vacío, demandas distintas, identidades iguales, versiones y físico disponible suficientes | Todo o nada; disminuye pendiente y aumenta reserva |
| `UNDO` | Reservado (sin autorización de salida), versión vigente, motivo del operador | Libera reserva y restaura pendiente una sola vez |
| `AUTHORIZE` | Reserva aún reversible, versión esperada | Bloquea deshacer sin descontar físico |
| `DEPART` | Salida autorizada y versión esperada | Descuenta físico una vez; consume reserva |
| `RETURN_REQUEST` | Salida consumada, cantidad pendiente de devolución, motivo | No modifica físico |
| `RETURN_ACCEPT` | Solicitud activa, versión de destino, política de ubicación | Suma físico una vez; no reabre pedido automáticamente |

**Idempotencia:** `requestKey` + representación canónica del contenido. Repetir el mismo comando retorna recibo y `replayed=true`, sin nuevo evento; reusar la clave con contenido distinto devuelve `IDEMPOTENCY_CONFLICT`. Además `RECEIVE` bloquea el mismo `receiptBusinessKey` aunque se envíe con otra clave. Intentos rechazados no registran recibo ni cambian estado; la API definitiva deberá definir su propia auditoría de denegaciones.

**Concurrencia:** el validador en memoria exige `expectedVersion` y valida todos los integrantes de un lote de reserva antes de cambiarlo. **NO implementa bloqueo entre dos procesos, ni resistencia a concurrencia real de red**. INT-04 debe repetir esas verificaciones en transacción DB con bloqueo de filas por orden determinista, índices únicos, compare-and-swap y eventos/recibos atómicos.

## 4. Alcance funcional y supuestos explícitos

| Tema | Estado |
| --- | --- |
| Existencia / reserva / pendiente separados | Confirmado como objetivo de B2/B3-B |
| Reservas sobre almacén TEMPORAL | **Pendiente**; `temporaryReservable=false` por defecto |
| Devolución con ingreso directo a STOCK | **Pendiente**; `acceptReturnsDirectlyToStock=false` por defecto |
| Devolución aceptada reabre pedido | No automática; política comercial por definir |
| Ajuste de inventario / rebaja con reservas activas | No implementado; requiere permiso e integridad transaccional |
| Stock elegible vs. stock físico desconocido | Solo valores acreditados entran al contrato; unknown falla cerrado |
| Producto/sexo/tamaño/condición y equivalencias T1/SharePoint | Identidades explícitas; **mapping de catálogos pendiente** |
| Precisión KG, UoM y densidad aplicada | Propuesta de milésimas kg, no imposición productiva |
| Revisión de capacidad, asignación Chofer, lote de carga y sobrecarga | Fuera de este contrato, con gobernanza INT-04 |
| Autorización salida / partida / devolución | Eventos distintos, roles y permisos backend aún por definir |
| P06 / DB-02-N | Pruebas de permisos para Carga; **no** implica autorización de stock, recepción o despacho |
| DDL en `t2` | **No ejecutado**, ni se crearon tablas de movimientos |

La disponibilidad del contrato depende de políticas inyectadas **solo para simulación controlada**, jamás de un booleano del navegador como sustituto de una autorización del servidor.

## 5. Gates de QA y salida

Suite `t2InventoryContract.qa.ts` demuestra, con datos sintéticos:
- Llegada sin físico; recepción idempotente y dedupe por negocio.
- Traslado TEMPORAL→STOCK conserva total y demanda intacta.
- Reserva no modifica físico; dos demandas compiten por mismo bucket; prueba de versión obsoleta y falta de disponible.
- Batch multidemanda todo o nada y reparto de **una misma demanda entre buckets de lotes distintos**, acumulando el pendiente una sola vez; rechazo de pares demanda/bucket duplicados, cantidades agregadas insuficientes y unidades/productos incompatibles; TEMPORAL excluido.
- Undo restaura pendiente, sin físico; luego autorización lo bloquea.
- Salida decrementa físico una vez; replay no descuenta nuevamente; disponible continúa correctamente.
- Solicitud devolución no suma físico; aceptación única suma a TEMPORAL, no reabre pedido; no excede lo despachado. Una devolución identifica también el **bucket/lote de salida** original para no imputarla a otro lote de la misma demanda.
- Densidad acreditada usada solo para proyectar jabas; KG no convertido.

**Gate de INT-03-A:** TypeScript y pruebas INT-02/03, regresiones B2/B3-B, build aislado. Documentar SHA y resultados; **CI PASS no autoriza persistencia**.

**Gate INT-03-B / INT-04:** aprobar permisos/casos abiertos, esquema privado, event key y business key, atomicidad concurrente real, rollback, identidad de actor y relación trazable Carga↔Pedido↔Lote. La corrección SQL G1 aplicada directamente en DB-02-N sigue necesitando reconciliación del historial de migraciones antes de nuevos `db push`.

**Estado de Supabase del 24/11/2026:** el esquema `t2` sigue conteniendo seis tablas del ciclo de cargas y permisos (`loads`, `load_readiness`, `operational_duties`, `action_grants`, `permission_operations`, `permission_audit_events`). No hay tablas persistentes de stock, reservas, lotes, tickets o pesadas.

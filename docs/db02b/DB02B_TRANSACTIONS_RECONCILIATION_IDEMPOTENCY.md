# DB-02-B | Transacciones, conciliación e idempotencia — QA aislado

> **CONTINUIDAD DB-02-C (2026-11-20):** [QA de autorización/corrección](../db02c/DB02C_AUTHORIZATION_CORRECTIONS_QA.md) añade permisos ficticios por carga, aprobación simulada y compensación contable separada de movimientos físicos, con [CI aislado PASS #44803654895](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44803654895). La reconciliación original `reconciliation_differences()` de DB-02-B **no incorpora compensaciones**; DB-02-C incluye `reconciliation_differences_c()` solo para sus escenarios QA. No reutilizar ambas como un ledger operativo ni inferir autenticación Supabase real.


> **CI AISLADO VERIFICADO — 2026-11-20:** [GitHub Actions run #44784108122](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44784108122) terminó **SUCCESS**. PostgreSQL 17 descartable pasó validación de DDL QA, permisos denegados, casos seriales, reintentos y **dos sesiones concurrentes**: claves distintas con saldo insuficiente y misma clave con un único efecto. **Esto no equivale a permisos, RLS operativo, liquidación, trazabilidad comercial ni ejecución sobre Supabase real.**

**Fecha:** 2026-11-20 (Perú).  
**Estado:** IMPLEMENTACIÓN EXPERIMENTAL **SOLO EN POSTGRESQL 17 DESECHABLE**.  
**No es migración de Supabase. No modifica producción ni autoriza escrituras T2.**  
**Procedencia:** [DB-02-A](../db02a/DB02A_SCHEMA_AND_SECURITY_DESIGN.md), [DB-01.4-C](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md), [transferencias directas](../WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md).

## 1. Entregables versionados

| Recurso | Función |
|---|---|
| [DB02B_QA_TRANSACTIONS_DO_NOT_APPLY.sql](DB02B_QA_TRANSACTIONS_DO_NOT_APPLY.sql) | Definición protegida de 2 tablas de QA y 3 funciones `SECURITY INVOKER`, sin permisos a clientes |
| [disposable-fixture.sql](../../tools/db02b/disposable-fixture.sql) | Datos totalmente ficticios para seis cargas, ubicaciones, productos P/Q, tres retornos y saldos de prueba |
| [serial-acceptance.sql](../../tools/db02b/serial-acceptance.sql) | Pruebas de transferencias, insuficiencia, misma clave, carga incompleta, destino exclusivo, CONTROL, discrepancias |
| [concurrent-acceptance.sh](../../tools/db02b/concurrent-acceptance.sh) | Dos conexiones reales compitiendo por una existencia y dos reintentos simultáneos del mismo movimiento |
| [verify-qa.cjs](../../tools/db02b/verify-qa.cjs) | Lint estático de fusible, restricciones, ausencia de GRANT y ausencia de SECURITY DEFINER |
| [CI PostgreSQL descartable](../../.github/workflows/t2-db02b-isolated.yml) | Compila copia temporal de DB-02-A/DB-02-B, verifica seguridad, ejecuta casos con datos falsos |

**Protecciones:** DB-02-B SQL comienza `BEGIN; DO RAISE EXCEPTION;...` y termina `ROLLBACK;`. Los archivos de código no están en `supabase/migrations/`. GitHub Actions quita el fusible **solo** en una copia temporal para la base PostgreSQL 17 de servicio, cuyo ciclo de vida termina al finalizar el job. Se utilizan tablas maestras falsas `public.fleet_units`, `products` y `profiles`; ningún secreto Supabase.

## 2. Exactitud de la transacción QA

**Caso simulado:** C-001 retornó con 20 jabas del producto P y 5 del Q. El destino final C-002 debe recibir ambas partidas, sin pesar nuevamente.

La función `t2_qa.transfer_remainder(...)` ejecuta en **una misma transacción de PostgreSQL**:
1. Valida cantidad positiva, unidad, identidad de la operación y actor simulado.
2. Obtiene un bloqueo transaccional por clave idempotente (`pg_advisory_xact_lock`). Si la clave ya fue procesada, compara el hash SHA-256 del payload y **retorna el mismo `movement_id` sin aplicar otro débito**. Reutilizar clave con datos distintos se rechaza.
3. Bloquea la carga de origen (`SELECT ... FOR UPDATE`), valida retorno registrado, ausencia de certificación de vacío previa, destino **Fijo o C-002** con mismo camión y relación anterior, y que el saldo de retorno se traslada a **UN solo destino**.
4. Bloquea y verifica existencia positiva del producto/unidad en la tabla temporal de QA. Si la cantidad solicitada excede el saldo, falla toda la transacción.
5. Inserta una petición y exactamente **un movimiento físico** con una línea de cantidad y unidad, descuenta en origen y acredita el mismo valor en destino.
6. Al finalizar PostgreSQL confirma todos esos efectos juntos o **ninguno** ante error (rollback de la sentencia/transacción). No se crea pesada ficticia.

**No hay saldo negativo permitido en la tabla QA.** La dimensión simplificada `producto + unidad + ubicación` sirve exclusivamente para comprobar el algoritmo. El negocio **NO ha ratificado** aún cómo se distinguen clasificación, calidad/condición, aves, kilos, procedencia o lotes mezclados. No se reutilizará este grano como esquema de inventario productivo por comodidad.

### Qué no implementa

- No es una función de producción ni gestiona usuario real / claim Supabase.
- No implementa RLS funcional de chofer/Auxiliar. `t2` y `t2_qa` siguen **sin grants ni policies** y las funciones de QA tienen `EXECUTE` revocado para `PUBLIC`, `anon` y `authenticated`.
- No aprueba salida ni inserta `t2.departure_approvals`. La función de consulta `second_departure_evidence_ready` es un **diagnóstico de evidencias**; solo comprueba retorno, transferencias completas, certificado físico simulado de cliente, destino único y conciliación, **no** la autorización del Auxiliar.
- No registra descargas en sede ni pesos físicos, cross-docking, devoluciones del celular, merma, mortandad, liquidación, cambios de pedido/cliente ni CONTROL real.
- No permite corrección/reversión después de consumido el movimiento; no significa que esas operaciones estén descartadas.
- No usa operación offline (backlog), aunque sí cubre retransmisión online y carreras entre requests.

## 3. Fórmula de conciliación utilizada en QA

Para cada `ubicación + producto + unidad`:

```text
esperado = apertura_QA + entradas_de_movimientos_QA - salidas_de_movimientos_QA
diferencia = esperado - saldo_actual_QA
PASS cuando no existen diferencias
```

`t2_qa.reconciliation_differences()` reconstruye todo el esperado desde una **apertura ficticia** y movimientos `movement_kind = QA_REMAINDER` guardados; lo compara contra posiciones actuales ficticias. No suma jabas con aves, no estima pesos, ni considera CONTROLes de auditoría.

Para evitar un falso PASS, la suite altera deliberadamente 20 → 19 jabas del destino, comprueba que se detecta desbalance y luego lo revierte dentro del entorno de pruebas.

**Limitación explícita de QA:** la revisión de elegibilidad requiere que **toda** la base aislada concilie; producción tendría que acotar a carga/operación o tener garantías transaccionales más fuertes. El historial de apertura es simulado y no es un ledger real.

## 4. Matriz de pruebas

| ID | Aserción aislada | Resultado esperado |
|---|---|---|
| B2-01 | Transferencia 20 jabas P: C-001 → C-002 | Origen −20, destino +20, un movimiento; **0 pesadas nuevas** |
| B2-02 | Reenvío con misma clave y payload | Mismo ID, sin segundo movimiento ni saldo duplicado |
| B2-03 | Mismo identificador con payload diferente | Rechazo; estado persistente intacto |
| B2-04 | Solicitud mayor al disponible (21 vs 20) | Rechazo con rollback, ni evento idempotente residual |
| B2-05 | Cantidad negativa | Rechazo |
| B2-06 | Producto Q restante 5 jabas | C-002 no elegible hasta transferirlas |
| B2-07 | Intento de dividir P/Q entre C-002 y Fijo | Rechazo antes de confirmar transferencia |
| B2-08 | Solo retorno, sin certificación física cliente | No se declara elegible para segunda salida |
| B2-09 | Retorno + remanente cero conciliado + certificado | Diagnóstico de elegibilidad **verdadero**, autorización Auxiliar **no ejecutada** |
| B2-10 | Cambiar manualmente saldo destino tras transferir | Conciliador detecta diferencia y bloquea elegibilidad |
| B2-11 | Repesada CONTROL | No crea segundo movimiento ni modifica saldo |
| B2-12 | Intentar transferir después de certificar vacío | Rechazo |
| B2-13 | Dos claves distintas: dos solicitudes de 8 jabas sobre 10 | **Una sola** confirmada; otra rechazada; 2 quedan en origen |
| B2-14 | Dos sesiones con la **misma clave** y solicitud de 5 sobre 5 | Dos respuestas correctas, **un solo** movimiento; saldo final 0/5 |
| B2-15 | Reconciliación completa tras concurrencia | Sin diferencias entre aperturas + movimientos y saldos |
| B2-16 | Aislamiento de acceso | `t2_qa` sin policies, sin schema USAGE ni EXECUTE para cliente; RLS+FORCE en sus dos tablas |
| B2-17 | Fusibles y no migración | SQL original aborta, termina ROLLBACK, no toca `supabase/migrations/` |

**Nota:** La suite verifica **verdadera concurrencia entre dos sesiones** de PostgreSQL en el servicio descartable. Ninguna de estas aserciones representa pruebas de rendimiento bajo carga, pruebas de RLS por usuario real, ni una garantía automática de consistencia ante correcciones.

## 5. Gates para DB-02-C

1. Decidir qué representa **saldo completo** por producto, jabas, aves, kg, condición, procedencia y mezclas.
2. Mapear **Auxiliar** a un usuario/capacidad concreta dentro de los cinco roles existentes, sin modificar el enum por ahora; quién puede transferir, corregir y liquidar.
3. Definir manejo de **anulación, transferencia revertida, diferencias** y movimientos posteriores a certificación.
4. Integrar fuentes de pedidos de venta/cliente genérico sin reutilizar tablas de compras T1.
5. Staging aislado aprobado para una migración real, revisión de seguridad RLS, pruebas con cuentas QA de roles; HW04/HW05 sigue bloqueando capturas de pesadas productivas.

**Decisión de alcance:** no ampliar roles ni desarrollar offline en DB-02-B. No añadir escribir T2 por navegador, cambiar tablas existentes ni abrir RPC QA.

## 6. Estado verificable

- GitHub: rama `feat/phase2-t2-db02b-transactions-isolated`, descendiente de DB-02-A.
- CI: véase `t2-db02b-isolated.yml`; consignar su ejecución **solo cuando concluya en SUCCESS**.
- Cambios Supabase real, `development`, Hostinger, HW03/HW05, Avicola5: **ninguno**.

# DB-01.3 — Cierre de la regla de transferencia directa T2→T2

**Fecha:** 2026-11-20.  
**Estado:** **CONFIRMADO FUNCIONALMENTE PARA EL MÉTODO DE REGISTRO DIRECTO**; pendiente cerrar la granularidad de saldos, actores, excepciones y modelo tecnológico.  
**Fuente:** respuesta textual del interlocutor del proyecto: **«basta registrar las cantidades transferidas»**, ante la pregunta explícita sobre si una transferencia directa desde el camión retornado C-001 a C-002 requiere nueva pesada operativa.

## 1. Decisión ratificada

**Para una transferencia física directa T2 C-001 → T2 C-002 no se exige nueva pesada operativa; basta registrar las cantidades efectivamente transferidas.** La operación tiene origen y destino distintos, es un movimiento real y afecta conceptualmente la disponibilidad futura, pero la documentación de cantidades **no constituye una nueva medición de peso**.

Se aplica junto con las reglas ya confirmadas:

- Cada salida/viaje genera un **nuevo `id_carga`**.
- El primer viaje debe haber retornado y su saldo restante debe trasladarse **íntegramente** a **un solo destino**: Fijo **o** nueva carga, sin duplicar existencias.
- Segunda salida permitida **sin liquidar la anterior**, solo cuando el retorno y la transferencia completa estén registrados y el **Auxiliar autorice la salida**.
- Recolocaciones de devoluciones a clientes se registran en **cantidades desde el celular del chofer**.
- Al descargar remanente en **sede/Fijo**, **sí hay pesada operativa de descarga**.
- CONTROL es repesada de auditoría, sin efectos automáticos de stock, merma, liquidación o cobranza.

## 2. Matriz de evidencia y movimientos, sin extrapolaciones

| Tipo de operación | Evidencia confirmada | Efecto conceptual | Riesgo si se confunde |
|---|---|---|---|
| `T2(C-001) → T2(C-002)` directa | **Cantidades registradas; nueva pesada NO obligatoria** | Reducir disponible de C-001 y aumentar en C-002 una sola vez | Inventar kg pesados o usar CONTROL para compensar |
| `T2 → sede/Fijo` descarga real | **Cantidades + pesada al descargar** | Salida de móvil, ingreso a Fijo con evidencia de báscula | Reutilizar automáticamente peso histórico como nueva lectura |
| `T2 → cliente` recolocación de devolución | **Cantidad registrada desde celular** | Disminuir saldo disponible móvil por entrega | Inventar captura física en cliente |
| `T1 → T2` cross-docking directo | **Una pesada operativa** | Un movimiento con salida/entrada | Duplicar pesada para contabilizar ambos extremos |
| `T1 → Fijo → T2` | **Dos pesadas físicas de movimientos distintos** | Ingreso y salida del almacén | Reetiquetar como un solo cross-dock |
| `CONTROL` | **Repesada independiente** | 0 movimientos, 0 cambios de saldo | Tratar diferencia como ajuste/merma automática |

**Nota sobre kg:** si C-001 conserva un peso medido históricamente y C-002 registra una transferencia **solo por cantidades**, ese peso puede conservarse únicamente con su **procedencia y naturaleza histórica explícitas**. No generar `peso_medido_transferencia` ni `captured_at` ficticios. La fórmula de conservación/derivación de kg para saldos mixtos es una decisión PENDIENTE y no se asume.

## 3. Invariantes de seguridad conceptual

1. **Una transferencia directa sin pesada no equivale a movimiento sin trazabilidad.** Debe identificar origen C-001, destino C-002, producto/condición si se conocen, cantidades y unidades, actor/instante, vínculo a retorno y petición única.
2. **Un solo destino** para el remanente final del primer viaje. No dividir ese saldo entre Fijo y C-002, aunque puedan existir distintas líneas de producto al mismo destino.
3. **Conservación por magnitud compatible:** no sumar javas con aves ni convertir cantidades a kg sin fórmula validada. Demostrar que el saldo de origen no queda disponible y que la misma existencia no aparece dos veces.
4. **Separación de eventos:** `RETORNO`, `TRANSFERENCIA`, `AUTORIZACIÓN DEL AUXILIAR`, `SALIDA` y `LIQUIDACIÓN` no son un mismo hecho.
5. **No reescritura silenciosa:** el saldo histórico de C-001 se explica por sus operaciones, no mediante cambiar el `id_carga` de una pesada original a C-002.
6. **No duplicar por reintentos/concurrencia:** si el chofer o auxiliar reenvía una solicitud, debe verse un único movimiento aceptado, con diseño idempotente posterior.
7. **CONTROL excluido:** no reemplaza ni valida por sí mismo la transferencia operativa.
8. **Fail-closed antes de salida:** sin retorno acreditado, saldo trasladado completamente y no duplicado, y autorización del Auxiliar, no habilitar C-002.

## 4. Casos de aceptación para el modelo posterior (no ejecutados)

| ID | Escenario | Resultado conceptual |
|---|---|---|
| DT-01 | Retorna C-001 con 20 jabas de producto P. Se transfieren 20 jabas directamente a C-002 y registra operación | No generar pesada; C-001 queda sin 20 jabas, C-002 dispone de 20, sujeto a autorización Auxiliar para salir |
| DT-02 | La misma solicitud de DT-01 se envía dos veces | Un único movimiento lógico, sin dos créditos de 20 jabas |
| DT-03 | C-001 retorna con 20 jabas P; se intentan transferir 25 | Rechazar por disponibilidad insuficiente; no persistir efecto parcial |
| DT-04 | C-001 retorna con 20 jabas P; se transfieren 10 a C-002 y 10 a Fijo | Rechazar como distribución del **remanente final** entre dos destinos |
| DT-05 | C-001 vuelve con 20 jabas P; se descargan a Fijo | Registrar cantidades **y pesada real de sede**; no usar el caso sin pesada directa T2→T2 |
| DT-06 | Una repesada CONTROL marca un peso diferente | Conservar solo observación de auditoría; no alterar existencia, merma o autorización |
| DT-07 | No hay kg recién medidos en la transferencia directa | No inventar kg ni fecha de pesada; registrar cantidad con unidad y origen |
| DT-08 | C-001 tiene jabas P y Q, solo se transfiere P | No marcar saldo total como transferido: Q sigue disponible |
| DT-09 | C-001 ha retornado y se transfirió todo, pero falta Auxiliar | Segunda salida bloqueada |

## 5. Estado DB-01.3 después de esta confirmación

**Cerrado:** método de evidencia para transferencia **directa T2→T2** (cantidades sin pesada nueva), destino único del remanente final, pesada en descarga a sede, cantidades de recolocaciones desde celular, identidad por salida.

**Sigue pendiente:** semántica y desagregación de saldo completo por producto, aves, jabas, condición y kg; validación de cero; responsables de transferir y corregir; procedimiento de discrepancias, anulación y sincronización sin red; ubicación Fijo y catálogo; captura de comercial provincial/SharePoint; permisos reales del Auxiliar; merma y mortandad en liquidación. Ningún pending se considera solucionado por añadir el caso directo.

**Siguiente entregable:** [WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md), esquema **lógico preliminar**, NO migración SQL.

**Sin DDL, sin nuevas tablas/RPC, sin escrituras de datos, sin modificación a la PC del cliente y sin despliegue**.

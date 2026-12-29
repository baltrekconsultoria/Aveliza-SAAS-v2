# Warehouse T2 — Rebaseline funcional/arquitectónico v11 (F2-R0)

> **Actualización R2.1:** [WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md](WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md) consolida las decisiones posteriores sobre pesada/movimiento, sesiones T2, devoluciones, recolocaciones, anulación, merma y elegibilidad de Pedido `Confirmado`. Este documento conserva el contexto F2-R0; el modelo R2.1 prevalece para esos temas.

**Respuestas funcionales trasladadas:** una pesada corresponde a un movimiento físico y no se duplica por redistribución; en cross-dock la misma pesada física respalda salida T1 y entrada T2. La placa identifica la unidad, mientras ruta y sesión de carga son conceptos distintos. Las devoluciones completas/parciales reincorporan disponibilidad T2 y las recolocaciones pueden ser múltiples, parciales y de procedencia mezclada. La fórmula de merma, liquidación, reapertura y efectos de inventario continúan pendientes.

**Estado:** documental, listo para revisión funcional. No autoriza implementación productiva.

**Entrada:** auditoría read-only del mockup Aveliza v11 y estado vigente de Fase 2. El mockup es una referencia de UX; no es una fuente de modelo ni una especificación de persistencia.

## Propósito

El nuevo alcance desplaza el centro de Fase 2 desde una pantalla de recepción/pesaje aislada hacia una operación de despacho y movimientos físicos trazables. Este documento consolida lo confirmado, preserva las fronteras válidas ya construidas y establece los gates antes de diseñar SQL, ledger o persistencia operacional.

## 1. Alcance confirmado

- Pesadas debe replicar la pantalla operativa actualmente usada, con HMI de alto desempeño: base neutra/gris; color únicamente para condición anormal, siempre acompañado de icono y texto.
- Los trailers T1 provenientes de Compras/T1 y los camiones T2 de Gestión de pedidos deben estar disponibles como contexto operativo futuro.
- Gestión de pedidos tiene dos columnas de origen: **Zonas** y **Clientes**.
  - Zona es una vista calculada de pedidos pendientes; no es un maestro que se edite.
  - Asignar una zona incluye sus clientes/pedidos asociados; Cliente permite una adición puntual.
  - La secuencia de entrega es zona -> grupo de entrega -> cliente; la carga sigue el orden inverso de entrega.
- Las cantidades operativas de capacidad se expresan en jabas equivalentes. Aves por jaba puede variar por pedido y debe conservar su significado histórico una vez acordado.
- Un proveedor puede aparecer por niveles de precio REDONDOS nivel 0, REDONDOS 1 y REDONDOS 2. La diferencia visual entre niveles será tonal/borde, no un flujo distinto.
- Al exceder capacidad, el operador decide ajustar o dividir. Un pedido puede atenderse parcialmente y en más de un camión.
- El pesador puede redistribuir cantidades entre proveedores como operación normal. Toda acción requiere un mecanismo de reversión trazable; su semántica aún debe definirse.
- Cada camión T2 se concibe como almacén móvil: se abre al iniciar carga y se cierra con liquidación. Entregas, recolocaciones, devoluciones y retornos son movimientos de ese almacén.
- Cross-docking no debe crear flujos de pesaje separados: la combinación de origen y destino determina el movimiento y el bloque de merma.

### Elegibilidad y cantidades comerciales confirmadas

- `TBR_CLIENTES.Estado_venta` contiene funcionalmente los estados **Pre-venta** y **Confirmado**.
- El nuevo módulo de despacho/pesaje trabaja con pedidos **Confirmados**. Un pedido **Pre-venta** no es elegible para el nuevo flujo T2.
- Las cantidades comerciales pertenecen a `TBR_CLIENTES_DETALLE`. Preventa y Confirmado se almacenan por separado.
- Las cantidades confirmadas visibles funcionalmente son cantidad, cantidad hembra y cantidad macho. Sus equivalentes de Preventa usan columnas separadas.
- Estas cantidades son independientes: no se debe inferir que una sea total y las otras un desglose.
- La edición vigente del detalle se realiza mediante formularios/`SubmitForm`.
- Los nombres internos físicos de campos SharePoint ya están evidenciados en `WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md`; sigue pendiente cerrar la correspondencia semántica de las familias de cantidades.

### Inmutabilidad comercial y reversión operativa

Al confirmar el pedido, el objetivo funcional del nuevo sistema es que el pedido comercial original quede congelado/no editable. Los ajustes posteriores de despacho, parciales, redistribución y pesaje pertenecen a Aveliza y no deben reescribir silenciosamente el pedido Confirmado de SharePoint.

La necesidad de deshacer/revertir en el tablero es operacional y distinta de desconfirmar o modificar el pedido comercial. La semántica técnica de reversión operacional sigue pendiente; este documento no define excepciones administrativas ni reapertura.

## 2. Partes anteriores que siguen vigentes

| Elemento | Vigencia | Límite que se conserva |
| --- | --- | --- |
| Aveliza-SAAS-v2 como base | Vigente | v11 no se fusiona ni se migra como producto. |
| Preview Warehouse T2 | Vigente como QA/read-only | Capturas siguen efímeras; no hay operación productiva. |
| `ScaleProvider` | Vigente | Es la frontera futura de hardware; el simulador no representa hardware. |
| Contexto T1 read-only | Vigente | Pedido/Ruta T1 son contexto y diagnóstico, no vínculo operativo implícito. |
| Pedido de Venta externo | Vigente como dominio de Pesadas | Solo los pedidos Confirmados son elegibles. Los nombres físicos conocidos se preservan en el discovery; siguen pendientes su correspondencia semántica de cantidades y demás discovery técnico. |
| Frontera source-agnostic y mapping | Vigente | No reparar datos de origen silenciosamente; mostrar incidencias. |
| Supervisor de despacho | Vigente | Decide corrección/autorización de inconsistencias; se debe auditar. |
| No acceso Graph desde navegador | Vigente | La arquitectura productiva sigue siendo server-side, si se aprueba. |

La diferencia entre pedido T1 actual, snapshot de ruta, cantidad programada y cantidad real sigue siendo diagnóstica y no determina por sí sola recepción, faltante, merma ni elegibilidad.

## 3. Conceptos reformulados

| Concepto anterior | Rebaseline |
| --- | --- |
| Pesada como captura aislada | La pesada debe definirse como evidencia de un movimiento físico; no basta una lectura de balanza sin contexto operativo. |
| Entrada / salida / transferencia como selector de UI | El par explícito origen + destino clasifica el movimiento. No se crearán flujos de pesaje por tipo. |
| Camión/ruta como destino visual | El T2 es un almacén móvil con ciclo abrir carga -> movimientos -> liquidar/cerrar. |
| Stock/lote derivado de pantallas | Stock, lote y trazabilidad futuros deberán derivarse de movimientos autorizados; su granularidad sigue pendiente. |
| Merma como diferencia de pantalla | La merma debe salir del cuadre acordado entre cargado, entregado/recolocado y retorno, con reglas de tolerancia y evidencia aún pendientes. |
| Undo de interfaz | Después de una pesada/movimiento deberá definirse anulación, contramovimiento, corrección o reapertura; un snapshot local no es suficiente. |
| Zona editable | Zona pasa a ser una vista calculada de pendientes; su prioridad/orden operativo no convierte la zona en maestro editable. |

## 4. Flujo conceptual objetivo

```text
Pedido confirmado
    -> Gestión de despacho
       (zonas calculadas, clientes puntuales, capacidad, parciales y LIFO)
    -> Apertura de almacén móvil T2 al iniciar carga
    -> Movimiento físico con origen + destino
    -> Pesada como evidencia del movimiento
    -> Entrega / recolocación / devolución / retorno
    -> Liquidación y cierre del almacén móvil T2
```

Este diagrama es conceptual. No decide todavía si una pesada puede distribuirse entre múltiples destinos, si varios pesajes forman un movimiento, ni cuál es la unidad de lote o sesión.

## 5. Matriz conceptual de movimientos

| Origen | Destino | Clasificación funcional | Consecuencia esperada, pendiente de contrato |
| --- | --- | --- | --- |
| Trailer T1 | Camión T2 | Cross-docking | **Confirmado:** el peso de descarga T1 es el mismo peso que alimenta la carga T2. Sigue pendiente si se modela como una sola pesada, evidencia compartida, un movimiento único o varias líneas/efectos asociados a una captura. |
| Trailer T1 | Cámara/módulo | Descarga a almacén | Ingresa a almacenamiento físico; falta definir lote, saldo y cierre de recepción. |
| Cámara/módulo | Camión T2 | Carga | Disminuye almacenamiento y aumenta saldo del almacén móvil. |
| Cámara/módulo | Cámara/módulo | Traslado entre almacenes | Movimiento interno con origen/destino físico explícito. |
| Camión T2 | Camión T2 | Trasbordo | Reduce un almacén móvil y aumenta otro; requiere autorización y trazabilidad. |
| Camión T2 | Cámara/módulo | Retorno | Reingresa remanente a almacenamiento; no debe inventar automáticamente un lote `-DEV`. |
| Camión T2 | Cliente | Entrega o recolocación | Reduce saldo T2; se debe distinguir entrega comprometida de recolocación. |
| Cliente | Camión T2 | Devolución | Aumenta saldo T2 y requiere motivo, condición/calidad, cantidad y destino posterior. |

Un movimiento futuro debe conservar al menos la identidad de sus extremos, cantidades/unidades relevantes y la evidencia de pesaje aplicable. Esta afirmación no fija aún tablas, columnas, cardinalidades ni ledger SQL.

## 6. Reglas confirmadas de gestión de despacho

| Regla | Estado |
| --- | --- |
| Dos columnas de origen: Zonas y Clientes | Confirmada |
| Zona = vista calculada de pedidos pendientes, no editable como maestro | Confirmada |
| Arrastrar/asignar zona agrega todos sus clientes/pedidos asociados | Confirmada |
| Cliente permite adición puntual | Confirmada |
| Entrega: zona -> grupo de entrega -> cliente | Confirmada |
| Carga: orden inverso de entrega (LIFO) | Confirmada |
| Capacidad en jabas equivalentes | Confirmada |
| Sobrecapacidad requiere decisión: ajustar o dividir | Confirmada |
| Pedido parcial y multi-camión | Confirmada |
| Aves/jaba puede variar por pedido | Confirmada; falta regla histórica exacta |
| Proveedor REDONDOS nivel 0, 1 y 2 | Confirmada |
| Separación de nivel solo tonal/borde | Confirmada |
| Redistribución entre proveedores por pesador | Confirmada |
| Toda acción se puede deshacer | Confirmada como necesidad; falta definir reversión operacional |

## 7. Qué no se hereda de v11

- `localStorage`, fixtures `MOCK_*`, identidades generadas con fecha/aleatoriedad y estado local como registro operativo.
- Pesos aleatorios y lectura de balanza simulada sin un proveedor de hardware detrás de un contrato.
- Selector `Entrada | Salida | Transferencia` como sustituto de origen/destino.
- Origen y destino solo visuales, sin vínculo con la captura, movimiento ni saldo.
- Almacén virtual por ruta como prueba de que ya existe almacén móvil productivo.
- Lotes, devoluciones `-DEV`, movimientos y liquidaciones mock como modelo productivo.
- Undo por snapshots de arrays; no compensa una operación persistida ni preserva auditoría.
- Cálculo de merma basado solo en totales presentados por pantalla.
- Proveedor/nivel como texto libre, incluido un nivel 3 fuera del alcance confirmado 0/1/2.
- Suposiciones implícitas de que un trailer T1, una pesada y una carga T2 tienen relación uno-a-uno.

## 8. Preguntas abiertas antes de persistencia

1. R2.1 confirma que una pesada corresponde a un movimiento físico y no se duplica por redistribución. Sigue pendiente su representación técnica y sus efectos, especialmente en cross-dock.
2. En cross-dock parcial, ¿una descarga T1 puede dividirse entre varios T2 y/o cámara? ¿Cómo se distribuyen peso, tara, jabas y evidencia?
3. ¿Un T2 puede cargarse desde varios T1 y varios almacenes dentro de la misma apertura? ¿Cómo se conserva el saldo trazable?
4. R2.1 distingue unidad física, ruta y sesión de carga; siguen pendientes la identidad relacional, reglas de reapertura y cierre/liquidación.
5. ¿Qué valida la liquidación y qué operaciones quedan prohibidas después del cierre?
6. ¿Cuál es la diferencia formal entre entrega, recolocación, devolución, retorno y trasbordo?
7. ¿Cuál es la fórmula de merma, sus tolerancias, su momento de cálculo y su responsable de resolución?
8. ¿Qué representa cada nivel REDONDOS 0/1/2, de dónde procede su distribución/clasificación y cuándo se congela frente a cambios de precio/proveedor?
9. ¿Cómo se conserva el factor aves/jaba histórico por pedido/línea y qué ocurre ante parcial, división o corrección?
10. ¿Qué significa deshacer tras generar una pesada o movimiento: anulación, contramovimiento, corrección aprobada o reapertura?
11. ¿Cuál es la fuente/criterio de pedidos pendientes que alimenta la Zona calculada, incluyendo pedidos parciales y multi-camión?
12. ¿Cuáles son los nombres internos físicos exactos de las columnas comerciales de SharePoint, sin alterar la semántica funcional ya confirmada?
13. ¿Cómo se asocian, si corresponde, Pedido de Venta, trailer/ruta T1, carga T2, proveedor y lote sin inferir un vínculo inexistente?
14. ¿Qué permisos, evidencia, motivo y auditoría se requieren para capacidad excedida, redistribución, devolución, recolocación y reversión?

## 9. Roadmap posterior al rebaseline

### F2-R1 — UX efímera

Validar el tablero Zonas/Clientes/Camiones, capacidad, parciales, LIFO y HMI neutra de alto desempeño con estado explícitamente efímero. No persistir ni simular un ledger.

### F2-R2 — Modelo conceptual

Resolver identidades, estados, cardinalidades, apertura/cierre del T2, movimientos, evidencia de pesada, liquidación, merma y reversión. Producir decisiones funcionales, no SQL.

### F2-R3 — Descubrimiento de datos

Cerrar los nombres internos físicos de SharePoint, la procedencia de distribución proveedor/clasificación, el factor aves/jaba, proveedor/niveles, trailers T1, camiones T2 y la fuente de zonas/grupos/clientes. La elegibilidad funcional de Confirmado ya está definida.

### F2-R4 — Contrato de pesaje

Definir contrato de lectura/captura: estabilidad, tara, operador, timestamps, idempotencia, evidencia, anulación, contingencia y relación con movimiento. Mantener `ScaleProvider` como frontera.

### F2-R5 — Hardware/offline

Realizar spike de hardware y decidir protocolo, estabilidad, calibración, desconexión, reintentos, modo manual y reconciliación offline. No usar el simulador como sustituto de estas decisiones.

### F2-R6 — Persistencia productiva

Solo tras cerrar los gates: diseñar persistencia, autorización, auditoría, movimientos compensables, saldos derivados, trazabilidad, liquidación y reportes de merma; luego implementar incrementos pequeños y verificables.

## 10. STOP GATE

**No diseñar ni implementar SQL operativo, tablas de ledger, migraciones, persistencia de pesadas, stock, lotes, almacén móvil ni movimientos productivos hasta resolver explícitamente:**

1. cross-dock, incluido reparto parcial T1 hacia T2/cámara;
2. apertura, liquidación y cierre del almacén móvil T2;
3. fórmula, tolerancias y resolución de merma;
4. reversión posterior a pesada/movimiento.

También permanecen bloqueados los vínculos productivos entre Pedido de Venta, T1, T2, lote y pesada mientras no se cierre su semántica y procedencia. Este gate prevalece sobre la apariencia funcional de v11.

## Veredicto

**F2-R0 READY FOR REVIEW**

El alcance está suficientemente consolidado para revisión funcional y para iniciar F2-R1/F2-R2 de forma controlada. No está autorizado todavía ningún diseño SQL operativo ni implementación productiva.

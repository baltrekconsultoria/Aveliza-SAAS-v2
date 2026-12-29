# Warehouse T2 — Contrato funcional de las siete listas de Pesadas (F2-R4.2-B)

**Estado:** contrato documental para revisión funcional. No autoriza implementación, persistencia, movimientos, cambios de datos ni acciones remotas.

## 1. Resumen ejecutivo

El HMI de Pesadas muestra siete regiones visuales equivalentes a listas y controles rotulados `AGREGAR A LISTA 1` a `AGREGAR A LISTA 7`. Está **OBSERVADO VISUALMENTE** que son siete y que los controles son similares; no se confirma qué representa cada lista ni qué registra cada control.

La bandeja QA actual conserva capturas efímeras e independientes de las listas. Los modelos A/B que se formularon antes del 27/10/2026 se preservan como histórico; la evidencia vigente describe captura directa vinculada a carga/asignación y no demuestra que la bandeja QA sea esa operación.

La única regla de corrección ya recibida es que una pesada errónea puede anularse; después de salida a ruta o recepción por peladero requiere autorización superior. Anular no equivale automáticamente a eliminar físicamente un registro. Sus efectos siguen pendientes.

## 2. Evidencia disponible y convención

| Marca | Uso en este contrato |
| --- | --- |
| **CONFIRMADO FUNCIONALMENTE** | Regla recibida y documentada como decisión funcional. |
| **OBSERVADO VISUALMENTE** | Visible en la fotografía local; no implica una regla no legible. |
| **OBSERVADO EN QA** | Verificable en el HMI/código QA actual; no prueba el comportamiento original. |
| **INFERIDO / HIPÓTESIS** | Posible explicación que requiere validación. |
| **PENDIENTE** | Sin evidencia suficiente; no se asume. |

Fuentes revisadas:

- `docs/WAREHOUSE_T2_HMI_PARITY_AUDIT.md`: inventario y límites de paridad.
- `docs/WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md`: pesada/movimiento, cross-dock y anulación.
- `src/features/warehouseT2/WarehouseT2WeighingHmi.tsx`, `weighingCalculations.ts` y `types.ts`.
- QA de pesaje/HMI: `warehouseT2WeighingHmi.qa.ts`, `warehouseT2WeighingCalculations.qa.ts` y `warehouseT2ScaleSimulator.qa.ts`.
- Fotografía local `../hmi-referencia-cliente.jpg`, externa al repositorio: siete paneles, controles `AGREGAR A LISTA N`, tres indicadores de balanza, área de promedios y acciones laterales. Los textos pequeños no permiten establecer columnas, destinos ni fórmulas.

**Contradicción relevante reportada, sin modificar documentos:** la auditoría anterior dice correctamente que no había fotografía dentro del repositorio auditado. La fotografía existe ahora fuera de él; por tanto mejora la observación visual, pero no convierte sus etiquetas poco legibles en significado funcional confirmado.

## 3. Matriz de las siete listas

Todas las celdas `PENDIENTE` expresan que no se debe inventar categoría, proveedor, lote, producto, clasificación, fórmula, destino, asignación ni ordenamiento.

| Identificador visual | Nombre funcional | Propósito | Columnas mostradas | Datos requeridos | Criterio de entrada | Criterio de salida | Orden de registros | Totales | Promedios | Relación con otras listas | Evidencia | Estado de validación |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lista 1 / `AGREGAR A LISTA 1` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |
| Lista 2 / `AGREGAR A LISTA 2` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |
| Lista 3 / `AGREGAR A LISTA 3` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |
| Lista 4 / `AGREGAR A LISTA 4` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |
| Lista 5 / `AGREGAR A LISTA 5` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |
| Lista 6 / `AGREGAR A LISTA 6` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |
| Lista 7 / `AGREGAR A LISTA 7` | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | PENDIENTE | **OBSERVADO VISUALMENTE** | PENDIENTE |

El HMI QA representa los mismos siete paneles como regiones visuales con contrato explícitamente pendiente. No contienen registros ni asignan automáticamente la bandeja de capturas QA.

## 4. Modelos candidatos de captura/asignación

### HISTÓRICO anterior al 27/10/2026

La siguiente matriz conserva las alternativas usadas para formular preguntas antes de contar con la guía del 27/10/2026. No es un contrato vigente ni evidencia de que la bandeja QA efímera implemente alguno de los modelos de negocio.

| Aspecto | Modelo A — captura directa en lista | Modelo B — captura seguida de asignación |
| --- | --- | --- |
| Regla candidata | El operario elige una lista y el control correspondiente registra la lectura de una balanza allí. | Primero se genera una captura identificable; después se la asigna a una lista. |
| Identidad del registro | **HIPÓTESIS:** la captura y el registro de lista podrían nacer como un único hecho. | **HIPÓTESIS:** captura y asignación son hechos distinguibles; se debe definir si el registro de lista tiene identidad propia. |
| Momento de captura | Asociado al accionamiento de la lista. | Previo a la asignación. |
| Selección de balanza | Debe definirse cómo se elige y si una lista determina algo. | La balanza debe quedar en la captura antes de elegir destino. |
| Prevención de duplicados | Requiere definir idempotencia entre lectura, botón y lista. | Requiere definir duplicado tanto al capturar como al asignar una captura ya usada. |
| Corrección de errores | Debe definir si corrige la captura, la pertenencia a lista o ambas. | Debe diferenciar corrección de captura frente a corrección/reasignación de destino. |
| Totales de sesión | Debe definir si suma todas las capturas válidas o solo registros en lista. | Debe definir si incluyen no asignadas y el tratamiento de asignación/reasignación. |
| Totales por lista | Debe definir base, inclusión y tratamiento de anulaciones. | Debe definir si agregan asignaciones, capturas subyacentes o ambos. |
| Reasignación | Solo existe si funcional confirma mover un registro ya creado. | Posible solo si funcional confirma cambiar/eliminar la asignación; no se presume. |
| Trazabilidad | Debe definir qué prueba lectura, lista, operador y cambio. | Debe definir vínculo entre captura, asignación, autor y cambios. |

### EVIDENCIA VIGENTE de la guía 27/10/2026

P-A2, p. 21, describe captura directa de balanza ya vinculada a `id_carga` e `id_asignacion`. En ese sentido, la guía describe el aspecto de captura directa del **Modelo A**; no confirma que el pesador elija libremente una lista, porque P-A1 indica que el sistema propone la carga y el pedido activos y el cambio lleva aviso.

El **Modelo B**, si se entiende como captura suelta seguida de asignación posterior, queda superado como alternativa funcional descrita por la guía. Esto no convierte la bandeja QA actual en una implementación productiva del Modelo A: sigue siendo una herramienta efímera, separada y sin asignación operativa demostrada.

### PENDIENTES

Permanecen sin resolver la granularidad de PSD-101 asociado a pedidos A y B frente a `id_asignacion`, las interacciones exactas del pesador al cambiar carga/pedido y si las siete listas son un máximo funcional o solo una distribución visual.

## 5. Contrato conceptual de registro

### Información que ya existe en `WarehouseT2PreviewCapture` (OBSERVADO EN QA)

| Información | Estado actual |
| --- | --- |
| ID de captura | `id`, generado al capturar en memoria. |
| Balanza | `scaleId`. |
| Fecha/hora | `capturedAt`. |
| Bruto | `pesoBruto`. |
| Tara total | `taraTotal`; también existe tara unitaria. |
| Neto | `pesoNeto`. |
| Jabas | `cantidadJabas`. |
| Aves teóricas/reales | `avesTeoricas` y `avesReales`; también existe `avesPorJaba`. |
| Fuente de lectura | `source` (`simulator` o `hardware` en el tipo, aunque el flujo QA usa simulador). |

Estas capturas son de sesión QA, efímeras, sin asignación operativa y sin relación física demostrada con movimientos, pedidos, T1 o T2. `weighingCalculations.ts` calcula tara total, aves teóricas y neto; el resumen QA acumula conteo, bruto, tara total, neto y jabas. Son acumulados descriptivos actuales, no totales de lista ni fórmulas funcionales aprobadas.

### Campos funcionales no confirmados

Producto, proveedor, clasificación, lista destino, pedido, trailer T1, camión T2, lote y sesión de carga son **PENDIENTES** para el registro de listas. No se amplían tipos ni interfaces, ni se establecen relaciones o cardinalidades físicas.

**CONFIRMADO FUNCIONALMENTE como límite:** una pesada evidencia un movimiento físico; en cross-dock una misma pesada física puede respaldar salida T1 y entrada T2 y no debe duplicarse por distribución administrativa. La forma de representar esa evidencia y los efectos de asignar a una lista siguen **PENDIENTES**.

## 6. Matriz de acciones pendientes

| Acción | Qué sabemos | Qué desconocemos | Datos que necesita | Resultado que QA debería verificar | Autorización o condición por definir |
| --- | --- | --- | --- | --- | --- |
| Capturar | QA actual captura lectura online, estable y con guardias básicas. | Si existe igual en el original; interacciones de carga/pedido y idempotencia. | Lectura, balanza, hora y datos de cálculo actuales; contexto futuro PENDIENTE. | Se crea una captura una sola vez o se bloquea con causa visible, según contrato aprobado. | Estabilidad real, selección de balanza, confirmación y prevención de doble registro. |
| Agregar a lista 1…7 | Controles visuales similares están observados. | Interacción exacta, propósito de cada número y cómo expresa la carga activa. | PENDIENTE. | Efecto aprobado para el control exacto, sin afectar otra lista indebidamente. | Carga/asignación, elegibilidad y permiso. |
| Seleccionar lista | Se ven siete paneles. | Si hay selección activa, foco, exclusividad o persistencia. | Identificador visual de lista; demás datos PENDIENTE. | Selección inequívoca o ausencia explícita si el modelo no la usa. | Semántica y navegación/táctil/teclado. |
| Consultar registro | La bandeja QA muestra capturas actuales. | Consulta equivalente de registros de lista y su detalle. | Identidad de registro/captura PENDIENTE. | Se muestra el detalle confirmado sin alterar estado. | Alcance de lectura y campos visibles. |
| Corregir pesada | Una inconsistencia puede ser decidida por Supervisor de despacho; la corrección futura requiere auditoría. | Qué se corrige, momento, efectos y UI original. | Registro, valores original/corregido, motivo, actor y fecha/hora como requisito futuro. | Conserva valores y motivo según contrato; no inventa efectos. | Autoridad exacta y flujo de continuidad. |
| Anular pesada | **CONFIRMADO FUNCIONALMENTE:** puede anularse y repesarse. | Efectos en lista, acumulados, historial, movimientos e inventario. | Registro, motivo/evidencia PENDIENTES. | Antes de salida, anulación y repesada según regla; sin borrado irreversible asumido. | Tras salida a ruta o recepción por peladero: autorización superior. |
| Repetir pesada | La regla funcional permite repesar tras anulación. | Si "repetir" existe como acción separada y cómo enlaza ambos hechos. | Lectura nueva; enlace a previa PENDIENTE. | Nueva captura no duplica silenciosamente una anterior. | Condición de anulación/corrección previa y trazabilidad. |
| Consultar totales | QA tiene resumen descriptivo de sesión. | Totales de cada lista, corte, inclusión, exclusión y fórmulas. | Registros incluidos definidos funcionalmente. | Valores explicables contra registros aprobados. | Regla de anulaciones/correcciones/reasignación. |
| Cambiar producto/proveedor/clasificación | Hay evidencia de contexto informativo T1 y de fuente futura de Pedido de Venta; no están en la captura. | Si existen en pantalla/listas y efecto operativo. | Identidad/origen de cada dato PENDIENTE. | Cambio autorizado conserva trazabilidad y no clasifica automáticamente. | Autoridad del Supervisor para decidir inconsistencia; catálogo/origen y propagación pendientes. |

No se afirma que todas estas acciones existan hoy en el software original.

## 7. Escenarios QA futuros

| Escenario | Precondición | Acción | Resultado esperado si está confirmado | Incógnitas pendientes |
| --- | --- | --- | --- | --- |
| 1. Primera pesada en una lista | Contrato de carga/asignación y lista aprobado. | Registrar primera pesada en lista autorizada. | Registro aparece solo conforme a la captura directa descrita y a las reglas aprobadas; acumulados definidos se actualizan. | Identidad, columnas, totales y permiso. |
| 2. Varias pesadas en misma lista | Primera pesada válida; regla de repetición definida. | Registrar pesadas adicionales. | Orden, totales y promedio siguen la fórmula aprobada. | Orden, fórmula e inclusión. |
| 3. Pesadas de distintas balanzas | Dos o más balanzas aptas y modelo aprobado. | Registrar lecturas de distintas balanzas. | Cada registro conserva balanza; totales obedecen contrato. | Selección, simultaneidad e idempotencia. |
| 4. Intento de doble registro | Lectura/captura previa identificable. | Repetir el mismo gesto o equivalente. | Se previene, advierte o permite según regla aprobada, siempre trazable. | Criterio técnico/funcional de duplicado. |
| 5. Lectura offline o inestable | Balanza en condición anómala. | Intentar capturar/agregar. | QA verifica el bloqueo actual solo si sigue aprobado para el flujo funcional. | Definición real de estabilidad, contingencia offline e interacción de carga/pedido. |
| 6. Corrección de producto equivocado | Producto confirmado y registro existente. | Solicitar/aplicar corrección. | Solo conforme a regla y autorización aprobadas, preservando auditoría requerida. | Alcance de producto, lista, totales y propagación. |
| 7. Anulación antes de salida | Pesada incorrecta antes de salida/recepción. | Anular y repesar. | **CONFIRMADO:** se permite anular funcionalmente y repesar; no se presume borrado físico. | Motivo, efectos, historial y UI. |
| 8. Anulación después de salida | Salida a ruta o recepción por peladero. | Solicitar anulación. | **CONFIRMADO:** requiere autorización superior. | Rol, evidencia, límites, efectos y registro de autorización. |
| 9. Cambio/reasignación de lista | Solo si se confirma que una asignación existe y es reasignable. | Cambiar destino. | Se ejecuta únicamente bajo la regla aprobada y con trazabilidad. | Si se permite, impacto en carga/asignación y totales. |
| 10. Totales tras corrección | Corrección/anulación aprobada. | Consultar totales de sesión y lista. | Reflejan exactamente la política aprobada. | Inclusión de anuladas, correcciones, repesadas y promedio. |

## 8. Dependencias funcionales y compatibilidad HMI

Todo incremento posterior debe conservar, salvo aprobación explícita diferente:

- tres balanzas simultáneas;
- simulador determinista;
- controles de captura validados;
- bandeja QA separada;
- acumulados descriptivos;
- siete paneles;
- pantalla única como objetivo de paridad;
- operación táctil/teclado;
- aislamiento de QA.

Representar siete paneles no los convierte en tablas productivas. Antes de modelar listas se requieren respuestas funcionales sobre: finalidad/nombre/columnas de cada lista; criterio de entrada/salida y orden; interacciones de carga/asignación; identidad e idempotencia; fórmulas/cortes de totales y promedios; reasignación; campos de producto/proveedor/clasificación; y efectos de corrección/anulación.

## 9. Roadmap condicionado

| Incremento propuesto | Alcance | Dependencia de aprobación funcional |
| --- | --- | --- |
| R4.2-C | Modelo efímero de cargas/listas. | Matriz de listas, relación con carga/asignación y simultaneidad validadas. |
| R4.2-D | Captura directa de pesadas QA asociada a carga/asignación. | Granularidad, balanza, idempotencia y PSD-101 resueltos funcionalmente. |
| R4.2-E | Totales y promedios acordados. | Fórmulas, cortes y tratamiento de correcciones/anulaciones aprobados. |
| R4.2-F | Pruebas de equivalencia operativa. | Contrato completo, evidencia visual/funcional suficiente y casos QA aprobados. |

## 10. STOP GATE

No se aprueba el modelo de listas ni el mecanismo de asignación mientras falten las respuestas funcionales indicadas. En particular, está bloqueado implementar listas productivas, persistencia, SQL, movimientos T1/T2, distribución automática, relaciones con pedido/trailer/camión/lote/sesión, nuevos atajos y cambios de acumulados existentes.

**Veredicto:** `F2-R4.2-B READY FOR DOCUMENTARY REVIEW`

Este veredicto solo declara listo el documento para revisión. No declara R4.2 funcionalmente aprobado ni elige un modelo sin respuesta del cliente.

## 11. Reconciliación con guía 2026-10-27

Fuente: `Aveliza_Almacenes_DespachoT2_Guia_Desarrollo_2026-10-27.docx`, versión 1, pp. 14, 21-23 (P41, P-A1 a P-A3 y P-B1). El detalle trazable y los STOP GATE comunes está en [WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md).

| Regla | Interpretación anterior | Nueva evidencia | Estado de la fuente | Consecuencia documental | Pendiente |
| --- | --- | --- | --- | --- | --- |
| WL-01 | Las siete listas eran paneles observados sin semántica. | Cada lista representa una CARGA/almacén móvil; una fila de pedido es una ASIGNACION. | DESCRITO POR LA GUÍA (P-A1). | Aclara las hipótesis históricas; la evidencia vigente y sus límites se registran en la sección 4, sin aprobar UI ni persistencia. | No se confirma máximo de siete cargas simultáneas ni columnas definitivas. |
| WL-02 | El destino de captura y asignación estaban pendientes. | Sistema propone carga/pedido activos según cola; pesador puede cambiar con aviso. | DESCRITO POR LA GUÍA (P-A1, P41). | La bandeja efímera QA sigue siendo distinta del modelo descrito. | Regla de aviso, permisos e idempotencia. |
| WL-03 | Eran posibles pesadas previas y luego asignadas. | La captura nace con `id_asignacion` e `id_carga`; no hay pesadas operativas sueltas para asignar después. | DESCRITO POR LA GUÍA (P-A2). | Contrato futuro debe tratar captura y destino como un hecho contextual. | La tensión con PSD-101 asociado a pedidos A y B queda abierta. |
| WL-04 | Totales/promedios pendientes. | Sumar solo pesadas no anuladas; kg/ave = suma kg / suma aves, ponderado. | DESCRITO POR LA GUÍA (P-A3). | Formula candidata documentada, sin cambiar acumulados QA. | Cortes, redondeos y efecto completo de anulación. |

No se modifica el HMI ni se promueve ninguna descripción a CONFIRMADO.

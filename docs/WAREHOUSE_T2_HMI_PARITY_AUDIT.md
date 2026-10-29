# Warehouse T2 — Auditoría de paridad HMI actual vs. Aveliza QA (F2-R4.0)

**Estado:** auditoría documental read-only. No autoriza implementación productiva, persistencia, hardware ni cambios remotos.

**Línea auditada:** `feat/phase2-qa-readonly` en `b079843` (`docs(warehouse-t2): map Power Apps sales order quantities`).

**Fuentes revisadas:** `WAREHOUSE_T2_REBASELINE_V11.md`, `WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md`, discovery y estado de Warehouse T2, `WarehouseT2PreviewPage.tsx`, `ScaleProvider`, `SimulatorScaleProvider`, `useScaleReadings`, `weighingCalculations`, tipos, contratos y QA locales de pesadas.

## 1. Resumen ejecutivo

El preview QA de Aveliza ya dispone de una base reutilizable y aislada para pesaje: tres lecturas simuladas deterministas, indicación de conexión/estabilidad, guardia de captura, cálculo de tara/bruto/neto, jabas y aves, y capturas de sesión puramente efímeras. También dispone de contexto T1 de solo lectura, además de tableros/hojas de despacho QA separados.

No es todavía equivalente operativamente a la pantalla actual del cliente. Faltan la composición de una sola pantalla, las siete listas operativas, promedios/totales equivalentes, clasificación y proveedor en la captura, atajos de pesaje confirmados, corrección/anulación y el contexto operativo enlazado de Pedido de Venta, trailer T1 y camión/sesión T2. No se debe resolver esos gaps con persistencia ni con una integración física durante R4.

La fotografía del HMI actual y Miro **no fueron localizados ni inspeccionados** en el workspace. La descripción funcional entregada por negocio se usa como inventario de referencia; por tanto, esta auditoría no aprueba una equivalencia visual definitiva. Las etiquetas y el significado de botones no visibles quedan pendientes de validación.

**Dictamen de paridad:** no aprobada aún; apta para revisión y para planificar R4.1–R4.5 dentro de QA efímero.

## 2. Convención de evidencia

| Marca | Significado |
| --- | --- |
| **OBSERVADO** | Comprobado en código/documentación local, o listado explícitamente en el inventario entregado. |
| **INFERIDO** | Deducción limitada a partir de evidencia disponible; requiere contraste funcional. |
| **PENDIENTE** | No comprobable con la evidencia local disponible. No se asume ni se implementa como hecho. |

La referencia a “software actual” proviene del inventario funcional proporcionado, salvo que indique expresamente que fue observado visualmente. No se atribuye significado a botones sin etiqueta verificable.

## 3. Inventario del HMI actual

### 3.1 Elementos identificados

| Elemento | Estado de evidencia | Alcance conocido |
| --- | --- | --- |
| Tres indicadores de balanza | **OBSERVADO (inventario proporcionado)** | Existen tres indicadores; no se confirma su nomenclatura, prioridad ni regla de selección. |
| Controles de captura | **OBSERVADO (inventario proporcionado)** | Hay controles de captura; campos, validaciones y confirmación exacta son **PENDIENTES**. |
| Área de comandos/atajos | **OBSERVADO (inventario proporcionado)** | Existe una zona dedicada; comandos, teclas y efectos son **PENDIENTES**. |
| Botones rápidos de selección | **OBSERVADO (inventario proporcionado)** | Se identifican botones rápidos, pero su etiqueta/significado individual es **PENDIENTE**. |
| Área de promedios | **OBSERVADO (inventario proporcionado)** | Hay promedios; numeradores, denominadores, periodos y uso operativo son **PENDIENTES**. |
| Siete listas operativas | **OBSERVADO (inventario proporcionado)** | Se cuentan siete listas; títulos, columnas, orden y relación entre listas son **PENDIENTES**. |
| Totales y resúmenes | **OBSERVADO (inventario proporcionado)** | Hay acumulados/resúmenes; métricas y cortes son **PENDIENTES**. |
| Acciones laterales | **OBSERVADO (inventario proporcionado)** | Hay acciones en lateral; su semántica, permisos y confirmaciones son **PENDIENTES**. |
| Distribución compacta de una pantalla | **OBSERVADO (inventario proporcionado)** | La operación se concentra en una pantalla. La equivalencia visual fina no fue inspeccionada. |

### 3.2 Límites de la evidencia visual

- No hay fotografía del puesto actual, mockup v11 ni exportación de Miro accesible bajo el repositorio auditado.
- No se confirmaron tamaño físico, resolución real, densidad, tipografía, color, idioma de rótulos, foco inicial, tabulación, ni feedback de error del sistema actual.
- “Siete listas” es un requisito de estructura, no autorización para inventar nombres, columnas, filtros, cálculos o acciones.

## 4. Inventario del HMI QA actual

### 4.1 Pesaje

- `SimulatorScaleProvider` publica una secuencia determinista, cíclica y en memoria de **BAL-01**, **BAL-02** y **BAL-03**; cada lectura incluye kg, `online`, `stable`, timestamp y fuente `simulator`.
- `ScaleProvider` separa HMI y origen de lectura mediante `getSnapshot`, `subscribe`, `start` y `stop`. `useScaleReadings` suscribe/desuscribe el ciclo con el ciclo de vida React.
- `WarehouseT2PreviewPage` presenta una tarjeta por balanza con peso, hora, estado online/offline, estado estable/inestable, neto estimado y botón **Capturar**.
- `canCaptureWeight` bloquea captura si la lectura está offline o inestable, si jabas no es positivo, si tara/aves son negativas o si bruto no supera la tara total.
- La captura efímera conserva balanza, bruto, tara unitaria/total, neto, jabas, aves teóricas/reales, timestamp y fuente. Se pierde al recargar y no se vincula a movimiento, pedido, T1 ni T2.
- Las entradas provisionales son cantidad de jabas, tara por jaba, aves por jaba y aves reales. `weighingCalculations` calcula tara total, aves teóricas y peso neto.

### 4.2 Contexto y navegación QA

- El HMI se accede como una pestaña independiente (`Pesaje HMI`) junto a `Tablero de despacho` y `Hoja de despacho QA`; por ello no cumple todavía el patrón de operación única sin navegación.
- El contexto de recepción T1 permite consultar Pedido T1, proveedor, granja, destino, líneas y rutas. Es explícitamente informativo/read-only y no modifica ni se enlaza con la captura.
- El detalle de ruta T1 expone chofer, placas de unidad/carreta y diferencias diagnósticas. Una diferencia no decide recepción, merma ni elegibilidad.
- El tablero y la hoja de despacho son UI QA separada y efímera. La hoja tiene un contrato de teclado para edición de despacho (`Enter`, `Tab`, `Esc` y flechas), pero no constituye un contrato de atajos de pesaje.
- Existe discovery/contratos para Pedido de Venta externo: sólo los pedidos `Confirmado` son elegibles funcionalmente. Aún no existe en el pesaje HMI un selector/enlace operativo de esos pedidos ni una asociación productiva con captura.

### 4.3 QA existente relevante

| QA | Evidencia que aporta | Límite |
| --- | --- | --- |
| `qa:warehouse-t2-scale-simulator` | Tres IDs, secuencia determinista, suscripción y parada del simulador. | No prueba hardware ni UX visual. |
| `qa:warehouse-t2-weighing` | Fórmulas y guardias de captura. | No prueba captura con contexto, corrección ni promedios. |
| QA de contexto T1/ruta/diagnóstico | Adaptadores y proyecciones read-only. | No crea vínculo operativo con pesaje. |
| QA de hoja/tablero de despacho | Estado efímero, advertencias y teclado del despacho. | No equivale a las siete listas ni al flujo actual de pesadas. |

## 5. Matriz de equivalencia

| Funcionalidad | Software actual | Aveliza QA | Gap | Evidencia | Prioridad |
| --- | --- | --- | --- | --- | --- |
| Lectura de balanzas | Tres indicadores **OBSERVADO (inventario)**. | Tres lecturas BAL-01/02/03 simuladas con kg, estado y timestamp. | Validar que IDs/orden/unidad/actualización representan al puesto real; no hay hardware. | Código `SimulatorScaleProvider`; visual actual no inspeccionada. | Alta |
| Selección activa de balanza | **PENDIENTE**: no se conoce el mecanismo actual. | Cada tarjeta permite capturar directamente; no existe selección activa persistente. | Confirmar si una balanza debe quedar activa, tener foco/atajo o exclusividad. | Código HMI; foto no disponible. | Alta |
| Captura estable | Controles presentes; regla exacta **PENDIENTE**. | Sólo online + estable + bruto mayor a tara y entradas válidas permiten capturar. | Confirmar definición física de estabilidad, ventana/tolerancia y confirmación manual. | `canCaptureWeight`; H-03 pendiente. | Alta |
| Bruto / neto / tara | **INFERIDO** como flujo de pesaje; no se verifican campos actuales. | Bruto leído; tara unitaria/total y neto calculados en memoria. | Confirmar si tara es por jaba, manual, predefinida o proveniente de lista/producto; faltan ajustes auditables. | Cálculos y captura QA. | Alta |
| Jabas y aves | Jabas/aves no confirmadas visualmente; el dominio las exige. | Cantidad de jabas, aves por jaba, aves teóricas/reales; guardias básicas. | Definir valores de origen, histórico por pedido/línea, validaciones y presentación por lista. | R2/v11 y HMI QA. | Alta |
| Clasificación de producto | **PENDIENTE**. | No existe en la captura de pesaje. | Definir catálogo/origen, selección rápida, visual y efecto operativo; no inferirlo desde botones. | Tipos/capturas no contienen producto. | Crítica |
| Proveedores | Su presencia/selección en pantalla actual es **PENDIENTE**. | Proveedor se muestra sólo dentro del contexto T1 informativo. | Falta asociación operativa y la representación confirmada de REDONDOS 0/1/2. | Contexto T1 y v11. | Crítica |
| Atajos de teclado | Área de comandos **OBSERVADA (inventario)**; comandos exactos **PENDIENTES**. | No hay atajos en pesaje. Sólo la hoja de despacho tiene contrato de edición. | Levantar mapa de teclas, foco, conflictos y feedback antes de implementar. | Código HMI y `WarehouseT2DispatchSheet`. | Alta |
| Siete listas | Siete listas **OBSERVADAS (inventario)**; contenido **PENDIENTE**. | Una tabla de capturas y tablas informativas T1/ruta; no son siete listas operativas. | Inventariar las siete listas con título, columnas, selección, total, origen y acción. | Inventario proporcionado; código HMI. | Crítica |
| Promedios | Área existente **OBSERVADA (inventario)**; fórmula **PENDIENTE**. | No hay agregados/promedios de pesadas. | Descubrir cada promedio y su condición de inclusión/exclusión. | Inventario proporcionado; ausencia en código. | Alta |
| Totales | Totales/resúmenes **OBSERVADOS (inventario)**; métricas **PENDIENTES**. | Contador de capturas y derivados por captura; sin resumen operacional consolidado. | Especificar totales de peso, jabas, aves, listas y corte temporal. | Inventario proporcionado; código HMI. | Alta |
| Corrección / anulación | **PENDIENTE** en HMI actual. | No existe edición, eliminación ni anulación de capturas. | UI efímera podrá simular una acción sólo tras confirmar semántica; producción bloqueada hasta definir autorización/auditoría/efectos. | R2.1 y captura HMI. | Crítica |
| Operación táctil | Botones rápidos y acciones laterales **OBSERVADOS (inventario)**. | Botones/select/input tienen altura mínima de 44 px en varias vistas; no se probó en tablet/puesto. | Diseñar áreas táctiles, foco y prevención de doble captura; validar en resolución objetivo. | JSX y requisitos UX. | Alta |
| Navegación | Una sola pantalla compacta **OBSERVADA (inventario)**. | Tres tabs de alto nivel y secciones apiladas; puede requerir scroll. | Consolidar HMI operativo en una composición fija; mantener dispatch/sheet fuera o como contexto no navegacional. | `WarehouseT2PreviewPage`. | Crítica |
| Alertas | No verificadas visualmente. | Estados online/offline, estable/inestable, disabled y errores de carga T1. | Aplicar HPHMI: neutro normal; color, icono y texto sólo para anomalía. Reducir color de estado normal actual. | HMI QA y v11. | Alta |
| Contexto T1 | Trailer T1 debe estar disponible a futuro; no se infiere relación actual. | Pedido/ruta T1 read-only con proveedor, granja, placas y diagnósticos; desacoplado de capturas. | Mostrar como contexto verificable, no como FK ni prueba de movimiento; definir trailer elegido y su relación futura. | Tipos/adaptadores y v11/R2. | Alta |
| Contexto de despacho T2 | Camión T2/Pedido son futuros contextos requeridos. | Tablero/hoja QA separados; no hay camión/sesión/pedido T2 asociado a captura. | Diseñar vínculo simulado visual sin persistir ni afirmar cardinalidades no confirmadas. | v11/R2 y componentes dispatch. | Crítica |

## 6. Brechas críticas para aceptación

1. No es posible certificar paridad visual u operativa definitiva sin fotografía/Miro disponibles y sin identificación de las siete listas, atajos, botones rápidos, promedios y totales.
2. El pesaje está distribuido en tabs/zonas y no replica el flujo compacto de una sola pantalla del puesto actual.
3. Falta el modelo visual de las siete listas y sus acumulados; la tabla de capturas no las sustituye.
4. La captura no contiene producto, clasificación ni proveedor operativo, y los contextos T1/T2 no se vinculan a ella.
5. No existe flujo QA de corrección/anulación. La semántica productiva sigue bloqueada: una anulación no es borrar una fila y puede requerir autorización superior tras salida/recepción.
6. Falta contrato funcional de teclado, foco, selección activa de balanza y prevención/feedback de doble captura.
7. Faltan pruebas visuales en 1600 × 900 y 1920 × 1080, incluidas densidad, overflow y accesibilidad táctil.

## 7. Funciones y fronteras reutilizables

| Elemento | Reutilización recomendada | Restricción |
| --- | --- | --- |
| `ScaleProvider` | Mantenerlo como frontera HMI–lectura; una UI equivalente puede consumir el mismo contrato. | No conectar RS-232/USB ni hardware en R4. |
| `SimulatorScaleProvider` | Mantener la secuencia determinista de tres balanzas para estados normales/anómalos y QA reproducible. | No representarlo como prueba de protocolo, calibración o estabilidad física. |
| `useScaleReadings` | Reutilizar suscripción y limpieza del ciclo de vida. | Conserva estado de lectura, no contexto/movimiento. |
| `weighingCalculations` | Reutilizar tara total, neto, aves teóricas y `canCaptureWeight`. | Las reglas son básicas; no reemplazan reglas de negocio ni auditoría. |
| `WarehouseT2PreviewCapture` | Extender sólo como estado de UI efímero para mostrar listas y acumulados simulados. | No convertirlo en entidad persistente ni añadir FK productivas. |
| Adaptadores T1 / diagnósticos | Presentar contexto verificable, proveedor, ruta y placas como referencia. | No acoplar la selección con captura ni derivar stock/merma. |
| Tablero/hoja de despacho QA | Reusar fixtures, principios de in-memory y aprendizajes de foco/teclado. | No confundirlos con contrato confirmado del HMI de pesadas. |

## 8. Comportamientos que falta confirmar

- Nombre, orden, finalidad y columnas de cada una de las siete listas; qué selección alimenta a qué control y si admiten scroll interno.
- Etiqueta y efecto de cada botón rápido, cada comando lateral y cada atajo; tecla de captura, cancelación, navegación y foco inicial.
- Cuál balanza queda activa, cuándo cambia, si captura automáticamente y cómo se evita capturar dos veces.
- Definición de lectura estable: duración, fluctuación permitida, tara, reinicio y comportamiento tras pérdida/reconexión.
- Fuente y selección de producto, clasificación, proveedor/nivel REDONDOS, jabas, tara y aves por jaba.
- Fórmulas/cortes de promedios y totales; tratamiento de correcciones, descartes, anulaciones y repesadas.
- Reglas visuales/táctiles reales: confirmación, deshacer, errores, permisos, sonidos y uso con guantes/tablet si aplica.
- Relación futura —si existe— entre Pedido de Venta `Confirmado`, trailer/ruta T1, proveedor, camión T2, sesión de carga y captura. No se infiere uno-a-uno.
- Contrato de corrección/anulación: motivo, actor, autorización, ventana temporal y efecto después de salida/ruta/peladero.

## 9. Recomendación de layout: una sola pantalla

### Principios

- Composición fija de altura de viewport, sin scroll general, para **1600 × 900** y **1920 × 1080** como resoluciones de prueba, no requisitos de monitor.
- Scroll interno únicamente dentro de cada lista cuando supere su capacidad visible; encabezados, indicadores de balanza, captura activa y totales deben permanecer fijos.
- Fondo gris/neutro y jerarquía tipográfica fuerte. Reservar color saturado, icono y texto explícito para offline, inestable, bloqueo, inconsistencia o error. El estado normal no debe competir visualmente.
- Controles táctiles de al menos 44 px, foco visible, orden de tabulación explícito y feedback inmediato de captura/no captura.

### Estructura propuesta (no implementada)

```text
┌──────────────────────────────── Contexto operacional fijo ────────────────────────────────┐
│ Pedido confirmado (simulado) | Trailer T1 (simulado) | Camión/sesión T2 (simulado) | alertas │
├───────────────────────────┬──────────────────────────────┬─────────────────────────────────┤
│ Indicadores BAL-01/02/03  │ Captura activa / datos rápidos│ Comandos y atajos confirmados   │
│ peso + estable + conexión │ producto · proveedor · jabas  │ acciones con estado y confirmación│
│ selección/foco explícito  │ tara · aves · bruto/neto      │                                 │
├───────────────────────────┴──────────────────────────────┴─────────────────────────────────┤
│ Promedios y totales fijados: peso, jabas, aves y métricas confirmadas                       │
├──────────────────────────────── siete listas operativas en paneles internos ───────────────┤
│ L1 │ L2 │ L3 │ L4 │ L5 │ L6 │ L7  (título, columnas y reglas: pendientes de discovery)    │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

Para 1600 × 900, la banda de listas debe usar una grilla de paneles densos y alturas internas con scroll; para 1920 × 1080 puede ganar filas visibles, no nuevas dependencias ni navegación. Si la evidencia funcional confirmara que una lista requiere revisión extensa, su panel podría expandirse temporalmente conservando indicador de contexto/captura y una vuelta de teclado clara; no se presupone ese comportamiento.

## 10. Roadmap recomendado R4.1–R4.5

| Incremento | Objetivo QA efímero | Criterio de salida |
| --- | --- | --- |
| **R4.1 — Estructura visual equivalente** | Construir la composición de una pantalla con tres balanzas, contexto simulado, captura, comandos, promedios/totales como placeholders explícitos y siete paneles aún sin semántica inventada. Aplicar HPHMI. | Revisado en 1600 × 900 y 1920 × 1080 sin scroll general; evidencia visual del cliente contrastada o limitación mantenida. |
| **R4.2 — Listas operativas** | Incorporar siete listas, selección, captura y acumulados simulados sólo después de obtener su inventario confirmado. | Cada lista tiene título, campos, relación, empty/error state, scroll interno y total acordados; reload sigue limpiando sesión. |
| **R4.3 — Atajos** | Implementar sólo teclas y acciones táctiles confirmadas, con foco, ayuda visible, prevención de doble captura y estados de bloqueo. | Matriz de atajos validada por negocio y pruebas de teclado/touch para captura, selección y cancelación. |
| **R4.4 — Contextos T1/T2** | Presentar enlaces simulados de trailer T1, Pedido de Venta `Confirmado`, camión y sesión T2 como contexto visual. | Se diferencia contexto de vínculo productivo; no hay persistencia, FK, stock, lote ni movimiento. |
| **R4.5 — QA funcional** | Comparar visual y operativamente contra pantalla actual con evidencia aportada por cliente. | Checklist de listas, botones, teclas, cálculos, anomalías, densidad y resoluciones firmado/observado; gaps remanentes catalogados. |

La secuencia propuesta se mantiene con una condición: R4.2 y R4.3 no deben fijar semántica de listas/atajos hasta el discovery del sistema actual. Si esa evidencia llega primero, puede alimentar R4.1 para evitar un layout ficticio.

## 11. Criterios de aceptación verificables

1. La pantalla QA muestra tres indicadores de balanza con identificador, kg, timestamp, conexión y estabilidad; estados anómalos usan texto e icono además de color.
2. Sólo una lectura online, estable y superior a la tara habilita la captura; QA cubre los casos offline, inestable, bruto igual/inferior a tara y entradas inválidas.
3. Bruto, tara, neto, jabas, aves teóricas y reales se presentan y sus fórmulas se conservan separadas; ningún cálculo se persiste.
4. En 1600 × 900 y 1920 × 1080 la operación esencial permanece visible sin scroll general; cualquier scroll está contenido dentro de listas que lo requieren.
5. Las siete listas no se consideran aceptadas hasta contar con sus siete títulos, columnas, selección, totales y relación funcional confirmados; no se reemplazan por una única tabla de capturas.
6. Los comandos de pesaje no se consideran aceptados hasta que cada tecla/botón rápido tenga nombre, condición, foco, feedback y efecto confirmados.
7. Todo control operativo esencial es accesible por teclado y táctil, con foco visible y bloqueo/feedback ante una captura no permitida.
8. Contexto T1 y T2 se rotula como simulado/read-only cuando corresponda y no altera la captura ni crea asociación persistente.
9. Corrección/anulación no se representa como borrado productivo; su simulación queda bloqueada hasta confirmar semántica, autorización y auditoría.
10. La revisión visual final exige inspeccionar foto/Miro o una sesión guiada del HMI actual; sin ella el resultado sólo puede ser “paridad funcional preliminar”.

## 12. STOP GATE

Este incremento se limita a la auditoría. Queda prohibido realizar:

- modificaciones productivas o de código como parte de esta auditoría;
- escrituras Supabase/SharePoint, migraciones SQL, backend nuevo o llamadas productivas;
- conexión RS-232/USB/7510 u otro hardware de balanza;
- ledger, lotes, stock, movimientos, sesiones productivas o persistencia de pesadas;
- asociación productiva de captura con Pedido, T1, T2, ruta, lote o proveedor;
- anulación/corrección productiva de pesadas;
- commit, push o deploy.

`ScaleProvider`, simulador determinista, estado efímero, feature/QA isolation y las restricciones de producción se mantienen sin cambios. El modelo R2.1 prevalece: una pesada es evidencia de movimiento físico; cross-dock no duplica peso; pero su representación, autorización, reversión y efectos siguen pendientes.

## 13. Veredicto

**F2-R4.0.1 READY FOR DESIGN REVIEW**

Listo para revisión de diseño basada en la fotografía real inspeccionada y para recibir validación funcional de sus textos y flujos. No está listo para declarar equivalencia operativa definitiva ni para implementar comportamiento productivo.

## 14. Evidencia visual real F2-R4.0.1

### 14.1 Fuente y alcance

Se inspeccionó visualmente `C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\hmi-referencia-cliente.jpg` (archivo presente, 31,591 bytes). La foto muestra un monitor en perspectiva y a distancia; permite confirmar estructura, ubicación y algunos rótulos, pero no permite leer con fiabilidad toda la microtipografía de celdas, columnas o botones. Esta sección prevalece sobre el límite previo que indicaba que la fotografía no estaba disponible. No altera los hallazgos anteriores: los precisa.

Estados utilizados en este inventario:

| Estado | Regla aplicada en esta inspección |
| --- | --- |
| **OBSERVADO** | Forma, ubicación o texto legible en la fotografía. |
| **PARCIALMENTE LEGIBLE** | Se distingue la región y parte del texto/estructura, pero no permite transcripción o semántica segura. |
| **NO IDENTIFICABLE** | La fotografía no permite determinar el texto, columna, cálculo o efecto. |

### 14.2 Inventario visual del HMI original

| Elemento | Estado | Evidencia visual sin inferencia |
| --- | --- | --- |
| Indicadores de balanza | **OBSERVADO** | Tres módulos contiguos en la franja superior izquierda, rotulados `Balanza 1`, `Balanza 2` y `Balanza 3`; cada uno muestra `0.0` en la foto y un control `Captura` debajo. |
| Controles de captura | **PARCIALMENTE LEGIBLE** | Bajo las balanzas hay tres controles `Captura`. En el bloque inmediatamente inferior/izquierdo se ven campos, cajas y selectores, pero sus etiquetas y reglas no se leen de forma completa. |
| Botones rápidos | **PARCIALMENTE LEGIBLE** | Cuadrícula superior central de botones compactos. Son legibles `F7`, `M8`, `F6`, `R10`, `D6` y `H12`; otros rótulos de la misma cuadrícula no se pueden transcribir con seguridad. |
| Área de promedios | **PARCIALMENTE LEGIBLE** | Panel superior derecho con cabecera `PROMEDIOS` y una tabla. Se alcanzan a leer `STOCK ANTERIOR` y `ALMACEN`; las cabeceras numéricas, fórmulas y alcance de los promedios no son legibles. |
| Área de comandos | **PARCIALMENTE LEGIBLE** | Zona de controles a la derecha de la cuadrícula de botones rápidos y sobre las listas; se aprecia una franja/botón cuyo texto parece incluir `Ingresar`, pero no es transcribible con certeza. |
| Lista 1 | **OBSERVADO** | Primer panel de la banda inferior, con botón/cabecera `AGREGAR A LISTA 1`. Tiene rejilla y resumen inferior visibles. Columnas no identificables. |
| Lista 2 | **OBSERVADO** | Segundo panel, `AGREGAR A LISTA 2`. Rejilla y resumen inferior visibles. Columnas no identificables. |
| Lista 3 | **OBSERVADO** | Tercer panel, `AGREGAR A LISTA 3`. Rejilla y resumen inferior visibles. Columnas no identificables. |
| Lista 4 | **OBSERVADO** | Cuarto panel, `AGREGAR A LISTA 4`. Rejilla y resumen inferior visibles. Columnas no identificables. |
| Lista 5 | **OBSERVADO** | Quinto panel, `AGREGAR A LISTA 5`. Rejilla y resumen inferior visibles. Columnas no identificables. |
| Lista 6 | **OBSERVADO** | Sexto panel, `AGREGAR A LISTA 6`; su contorno/cabecera está destacado en amarillo, evidencia de selección o atención visual cuya semántica queda pendiente. Rejilla y resumen inferior visibles. Columnas no identificables. |
| Lista 7 | **OBSERVADO** | Séptimo panel, `AGREGAR A LISTA 7`. Rejilla y resumen inferior visibles. Columnas no identificables. |
| Encabezados y columnas de listas | **NO IDENTIFICABLE** | Se distinguen filas de encabezado y columnas muy estrechas en las siete rejillas, pero el texto no puede leerse de manera fiable. |
| Totales | **PARCIALMENTE LEGIBLE** | En la parte inferior de cada lista se ven bandas de cifras/campos de resumen. Sus etiquetas, unidades, fórmulas y si son totales o promedios no son identificables. |
| Acciones laterales | **PARCIALMENTE LEGIBLE** | Columna vertical derecha con botones grandes: uno azul, uno rojo y controles grises; `CERRAR` es legible al pie. El texto/efecto de los botones azul, rojo y grises no se transcribe con certeza. |
| Distribución y jerarquía | **OBSERVADO** | Superficie única, densa y de estilo formulario. La operación primaria ocupa la mitad izquierda/superior; promedios la esquina superior derecha; siete listas la franja inferior; acciones persistentes el lateral derecho. |

No se asigna significado de negocio a `F7`, `M8`, `F6`, `R10`, `D6`, `H12`, al amarillo de Lista 6, a los totales ni a los botones laterales: la imagen por sí sola no lo prueba.

### 14.3 Matriz de equivalencia visual actualizada

| HMI ORIGINAL | AVELIZA ACTUAL | BRECHA | ACCION PROPUESTA |
| --- | --- | --- | --- |
| Tres balanzas simultáneas, compactas, con `Captura` por módulo. | Tres tarjetas BAL-01/02/03 con kg, estados, neto estimado y `Capturar`. | Aveliza conserva el número de balanzas, pero las presenta como tarjetas altas y separadas, no como la franja compacta de la referencia; ID/rotulación no equivalentes. | R4.1: tres indicadores horizontales compactos, con captura por balanza y una etiqueta configurable/confirmada; conservar lectura simulada. |
| Cuadrícula de botones rápidos, algunos con códigos legibles. | No hay botones rápidos de pesaje ni contrato de teclas. | Falta el bloque espacial y funcional. | R4.1: reservar la cuadrícula como controles deshabilitados/pendientes; R4.3 sólo implementa etiquetas y efectos confirmados. |
| Panel `PROMEDIOS` superior derecho con tabla y referencias visibles a stock/almacén. | No hay promedios ni resumen de stock. | Falta el panel y las métricas confirmadas. | R4.1: panel de promedios con estado `pendiente de regla`; R4.2 tras confirmar columnas, fuentes y fórmulas. |
| Siete listas, cada una con `AGREGAR A LISTA n`; Lista 6 resaltada en amarillo. | Una sola tabla de capturas de sesión. | Brecha crítica de reconocimiento visual y del modelo de trabajo; no se conocen las columnas. | R4.1: siete paneles/puntos de entrada visibles; R4.2: rejillas, columnas, selección y totales sólo con inventario funcional. Reservar un estilo neutro de selección, no asumir que amarillo equivale a estado final. |
| Resúmenes al pie de cada lista. | Contador de capturas, sin totales por lista. | Falta localización y contrato de agregados. | R4.2: footer fijo por lista con placeholders explícitos hasta validar métricas, inclusiones y cortes. |
| Acciones laterales persistentes y `CERRAR`. | Acciones de captura repartidas por tarjetas; no hay rail lateral. | Falta la ubicación familiar de acciones globales y la protección contra operaciones accidentales. | R4.1: rail lateral persistente con `Cerrar` no productivo y acciones no operativas deshabilitadas; R4.3 define confirmación, permisos y semántica. |
| Campos de captura concentrados bajo las balanzas. | Campos provisionales en un `aside` a la derecha de las tarjetas. | El contenido es provisional y su disposición no replica la zona activa de la referencia. | R4.1: bloque de captura bajo/contiguo a balanzas; mantener datos efímeros y etiquetas que no afirmen semántica no validada. |
| Un solo formulario visible de alta densidad. | Tabs de despacho, hoja y pesaje; contenido de pesaje apilado y potencialmente desplazable. | Falta la superficie operativa única reconocible. | R4.1: modo HMI aislado con cabecera fija, scroll interno sólo en listas y sin scroll general cuando el viewport lo permita. |

### 14.4 Composición equivalente propuesta para QA

La referencia sugiere, para una sola superficie HMI, estas proporciones aproximadas de composición (no son medidas de pantalla confirmadas):

- Banda superior: aproximadamente 40 % de la altura útil. Balanzas y captura ocupan cerca de dos tercios del ancho; botones rápidos/controles compactos cierran ese bloque; `PROMEDIOS` ocupa la esquina superior derecha.
- Banda inferior: aproximadamente 55 % de la altura. Siete listas en una sola hilera de paneles estrechos, con cabeceras `AGREGAR A LISTA n`, rejilla interna y footer de resumen.
- Rail derecho: aproximadamente 7-9 % del ancho, persistente desde debajo de promedios hasta el borde inferior; contiene las acciones globales y `CERRAR` al final.
- Elementos siempre visibles: tres balanzas, captura activa, botones rápidos, promedios, cabeceras de las siete listas, total/footer de cada lista y rail de acciones. Sólo el cuerpo de listas podría tener scroll interno.

Para QA se usarán **1600 x 900** y **1920 x 1080** como escenarios, no como resoluciones confirmadas. A 1600 x 900 se preserva la jerarquía anterior mediante densidad compacta, tipografía legible y paneles con scroll interno; a 1920 x 1080 se gana altura de filas y aire, sin crear una segunda superficie ni esconder controles esenciales.

Aplicación High Performance HMI: el fondo, paneles y valores normales deben ser neutros; una anomalía debe expresar color + icono + texto. La foto evidencia una Lista 6 amarilla, pero hasta conocer su regla se tratará como referencia de foco/selección y no como convención universal de alarma. Captura, anulación y acciones destructivas requieren foco claro, destino visible y confirmación proporcional; no se usará color como único indicador.

### 14.5 Validaciones mínimas solicitadas al funcional

1. Para cada Lista 1-7: nombre de negocio, propósito, columnas en orden, origen de datos, criterio de entrada/salida, selección, total/footer y relación con las otras listas.
2. Significado y efecto de cada botón rápido visible (`F7`, `M8`, `F6`, `R10`, `D6`, `H12` y los no legibles), y si son botones de UI, códigos de producto o atajos de teclado.
3. Mapa de atajos: tecla, foco inicial, navegación entre campos/listas, captura, cancelar, cerrar y conducta ante doble pulsación.
4. Selección de producto y proveedor: fuente, criterio de preselección, qué campo la muestra y si los botones rápidos la modifican.
5. Captura y asignación: campos requeridos, balanza activa, regla de estabilidad, confirmación, destino exacto de `Captura` y de `AGREGAR A LISTA n`.
6. Promedios/totales: definición, unidad, periodo/corte, inclusiones, exclusiones y significado de `STOCK ANTERIOR` y `ALMACEN` si esos rótulos se confirman.
7. Anulación/corrección: cuál control la activa, motivo, autorización, ventana temporal, efecto en listas/totales y auditoría requerida. No debe reducirse a borrar una fila.
8. Semántica del destacado amarillo de Lista 6 y de los botones lateral azul/rojo/grises antes de adoptar colores o acciones equivalentes.

### 14.6 Backlog R4.1 priorizado (sin implementar)

| Prioridad | Componente concreto | Alcance QA efímero | Dependencia de validación |
| --- | --- | --- | --- |
| P0 | `WarehouseT2HmiSurface` | Contenedor de viewport, cabecera fija y regiones sin scroll general. | Ninguna; conserva STOP GATE. |
| P0 | `ScaleStrip` y `ScaleIndicator` x3 | Franja compacta de tres lecturas y punto de captura por balanza, reutilizando proveedor/simulador. | Confirmar etiquetas/orden reales antes de fijarlos. |
| P0 | `ActiveCapturePanel` | Bloque de captura contiguo a las balanzas, con foco visible, validaciones existentes y explicación de bloqueo. | Campos definitivos y balanza activa pendientes. |
| P0 | `OperationalListGrid` + siete `OperationalListPanel` | Siete paneles visibles con cabecera `Agregar a lista n`, cuerpo de placeholder y footer neutro; scroll interno. | No crear columnas, filas ni totales ficticios. |
| P1 | `QuickActionPad` | Cuadrícula visual de acciones pendientes/deshabilitadas, preparada para touch/teclado. | Catálogo y significado de cada botón. |
| P1 | `AveragesPanel` | Ubicación y estados vacíos de promedios/stock, sin cálculos inventados. | Fórmulas, unidades y cortes. |
| P1 | `ActionRail` | Rail lateral con `Cerrar` no productivo, estados disabled y confirmaciones visuales. | Efecto de acciones azul/roja/grises, permisos y anulación. |
| P1 | `HmiStatusAndFocus` | Convenciones HPHMI: normal neutro; anomalía color + icono + texto; foco táctil/teclado. | Matriz de teclado y semántica del amarillo. |
| P2 | `WarehouseT2HmiViewport.qa` | Casos visuales 1600 x 900 y 1920 x 1080: sin scroll general, regiones persistentes y overflow interno. | Composición R4.1 disponible. |

El backlog no autoriza Supabase, SQL, hardware, persistencia, movimientos productivos, commit, push ni deploy. Todas las interacciones futuras de R4.1 mantienen estado exclusivamente en memoria y pueden quedar deshabilitadas hasta la validación funcional.

## 15. Reconciliación funcional de captura (guía 2026-10-27)

La guía v1, pp. 14 y 21, describe (sin etiqueta inequívoca de aprobación) franja de carga/cliente activo, hasta tres balanzas, cola en orden inverso y panel de pedidos bajo demanda (P41), además de listas=CARGA y filas=ASIGNACION (P-A1).

- Esto es **DESCRITO POR LA GUÍA**, no evidencia de que la implementación QA efímera sea equivalente ni autorización para cambiarla.
- P-A2 describe captura directa vinculada a carga y asignación y excluye pesadas operativas sueltas asignadas posteriormente; P-A3 describe exclusión de anuladas y promedio ponderado. No se implementan esas reglas en este incremento.
- El aviso al cambiar carga/pedido está descrito; la naturaleza bloqueante o excepcionable de validaciones de P25 sigue pendiente. En particular, no se decide qué casos admiten "Registrar igual con motivo".
- La pantalla tiene siete listas visuales en la referencia, pero la guía no confirma un máximo de siete cargas simultáneas. No debe codificarse ese límite.

La trazabilidad, tensión PSD-101 y dependencias se mantienen en [WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md).

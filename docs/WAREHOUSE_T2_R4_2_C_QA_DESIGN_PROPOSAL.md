# Warehouse T2 — F2-R4.2-C.0: propuesta de diseño QA para cargas y listas

**Estado:** **PROPUESTA DE DISEÑO** para revisión. No es aprobación funcional, autorización de implementación ni diseño productivo.

## 1. Propósito y límites

Este contrato prepara una futura implementación QA exclusivamente efímera de cargas/listas en Warehouse T2. Define límites técnicos, interfaces ilustrativas, fixtures y criterios verificables para descomponer F2-R4.2-C sin cambiar el modelo productivo.

Fuentes de autoridad documental:

- `WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md`.
- `WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md`.
- `WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md`.
- Diagnóstico técnico `F2-R4.2-C-PREP`.

Clasificación que se conserva:

| Estado | Aplicación en esta propuesta |
| --- | --- |
| **CONFIRMADO** | Una pesada representa un movimiento físico; `id_carga` identifica el móvil y placa/ruta son atributos; anular/recrear no es borrar. Ninguna de estas reglas crea tablas, estados productivos ni enlaces en este diseño. |
| **DESCRITO POR LA GUÍA** | Lista equivale a CARGA/móvil y fila a ASIGNACIÓN; el sistema propone carga/pedido activo y el cambio avisa. La guía describe captura directa contextual, pero no autoriza tocar la captura QA actual. |
| **PROPUESTA** | Las interfaces, fixtures, estados de presentación y secuencia de integración de este documento. |
| **PENDIENTE** | Columnas, totales, simultaneidad, máximo de cargas, reglas de selección/cambio, bloqueos, permisos, PSD-101, autorización logística y cualquier relación productiva. |

Quedan fuera de alcance: SQL, migraciones, Supabase, Graph, SharePoint, hardware, stock, ledger, movimientos, liquidación, anulaciones, permisos, pedidos reales, producción y persistencia. `Estado_venta = Confirmado` no representa autorización logística.

## 2. Arquitectura QA propuesta

La futura superficie debe mantener tres colecciones separadas:

```text
fixtures locales de cargas/asignaciones
                |
                v
WarehouseT2CargaListQaState  ---> selección y diagnósticos de presentación
                |
                v
paneles visuales de carga/lista (colección dinámica)

WarehouseT2PreviewCapture[]  ---> bandeja QA y resumen actuales, sin vínculo nuevo
ScaleProvider / simulador    ---> tres balanzas actuales, sin cambios
```

La relación carga → asignaciones se propone únicamente como estructura para representar paneles y filas sintéticas. No representa cardinalidad aprobada, clave foránea, pedido comercial, disponibilidad, reserva, movimiento ni autorización.

El número de paneles renderizados proviene de la colección de cargas. Siete es un caso visual de referencia, no un máximo de dominio.

## 3. Interfaces TypeScript ilustrativas

Las siguientes interfaces son pseudocontrato de diseño: no se crean ni se agregan a `types.ts` en este incremento.

```ts
/** PROPUESTA QA: identificador local, no una clave productiva. */
type WarehouseT2QaSyntheticId = string;

/** PROPUESTA QA: severidad de diagnóstico de presentación, no estado operativo. */
type WarehouseT2CargaQaDiagnosticSeverity = "info" | "warning";

interface WarehouseT2CargaQaDiagnostic {
  code:
    | "missing_assignment_reference"
    | "missing_inverse_assignment_reference"
    | "assignment_declares_unknown_carga"
    | "assignment_declares_other_carga"
    | "duplicate_assignment_reference"
    | "duplicate_carga_identity"
    | "duplicate_asignacion_identity"
    | "unknown_selected_carga"
    | "unknown_selected_asignacion"
    | "ambiguous_selected_carga"
    | "ambiguous_selected_asignacion";
  severity: WarehouseT2CargaQaDiagnosticSeverity;
  message: string;
}

/**
 * PROPUESTA QA. Representa una lista visual asociada a una carga sintética.
 * `displayLabel` no es placa, ruta, estado EN CARGA ni identidad logística.
 */
interface WarehouseT2CargaQa {
  id: WarehouseT2QaSyntheticId;
  displayLabel: string;
  presentationOrder: number;
  assignmentIds: readonly WarehouseT2QaSyntheticId[];
  diagnostics?: readonly WarehouseT2CargaQaDiagnostic[];
}

/**
 * PROPUESTA QA. Es una fila visual local de una carga.
 * `referenceLabel` es texto sintético; no es un vínculo a Pedido de Venta.
 */
interface WarehouseT2AsignacionQa {
  id: WarehouseT2QaSyntheticId;
  cargaId: WarehouseT2QaSyntheticId;
  referenceLabel: string;
  presentationOrder: number;
  diagnostics?: readonly WarehouseT2CargaQaDiagnostic[];
}

/** PROPUESTA QA: estado de interacción, completamente reiniciable al recargar. */
interface WarehouseT2CargaListQaState {
  cargas: readonly WarehouseT2CargaQa[];
  asignaciones: readonly WarehouseT2AsignacionQa[];
  /** Entrada solicitada; se conserva para diagnóstico aunque no sea resoluble. */
  requestedSelectedCargaId: WarehouseT2QaSyntheticId | null;
  requestedSelectedAsignacionId: WarehouseT2QaSyntheticId | null;
  /** Selección efectiva de presentación; null ante ausencia o ambigüedad. */
  selectedCargaId: WarehouseT2QaSyntheticId | null;
  selectedAsignacionId: WarehouseT2QaSyntheticId | null;
  diagnostics: readonly WarehouseT2CargaQaDiagnostic[];
}
```

### 3.1 Reglas de representación propuestas

1. Un fixture **válido** tiene IDs únicos de carga y asignación. Cada `assignmentIds` existe una vez, y la asignación referida declara el mismo `cargaId` que la carga contenedora.
2. Una asignación declara un solo `cargaId` para renderizado. Esto es una **PROPUESTA de presentación**, no decisión de cardinalidad funcional ni resolución de PSD-101.
3. `assignmentIds` y `WarehouseT2AsignacionQa.cargaId` son deliberadamente redundantes para verificar consistencia en ambos sentidos. El resolvedor QA emite, según corresponda, `missing_assignment_reference`, `missing_inverse_assignment_reference`, `assignment_declares_unknown_carga`, `assignment_declares_other_carga`, `duplicate_assignment_reference`, `duplicate_carga_identity` o `duplicate_asignacion_identity`. `missing_inverse_assignment_reference` describe una asignación que declara una carga existente pero no aparece en sus referencias; `assignment_declares_unknown_carga` distingue una carga declarada inexistente. Esta es una precisión técnica del contrato C.1 y no una regla funcional ni logística nueva.
4. Un fixture **negativo** puede introducir de forma deliberada IDs duplicados, referencias inexistentes, referencias repetidas o una asignación que declara otra carga. Sólo sirve para probar diagnósticos; nunca representa datos de negocio aceptados.
5. El resolvedor no repara, asocia, descarta ni selecciona silenciosamente un registro ambiguo. Conserva `requestedSelectedCargaId` y `requestedSelectedAsignacionId` como entrada diagnóstica; `selectedCargaId` o `selectedAsignacionId` efectivos son `null` si el ID es inexistente o ambiguo.
6. Ninguna interfaz incluye `WarehouseT2PreviewCapture`, peso, stock, lote, vehículo, placa, ruta, estado logístico, autorización, cantidad comercial ni `eligibleByStatus`.

### 3.2 Contrato de aislamiento

- Los fixtures se declaran localmente en un módulo QA futuro; no importan repositorios, adaptadores, RPC, clientes Supabase ni adaptadores Graph.
- No hay `fetch`, RPC, escritura, `localStorage`, `indexedDB` ni persistencia entre reloads.
- El estado carga/lista no se deriva de contexto T1, `WarehouseT2SalesOrdersQaView`, `WarehouseT2GraphListItem`, ni `eligibleByStatus`.
- `WarehouseT2PreviewCapture` queda idéntico. Capturas y cargas coexisten visualmente pero no se asocian, filtran ni acumulan entre sí.
- Ningún diagnóstico QA bloquea una acción logística: sólo explica una inconsistencia del fixture o de la selección local.

## 4. Matriz de fixtures y escenarios QA

| Escenario sintético | Fixture mínimo | Verificación técnica | ¿Requiere regla funcional previa? |
| --- | --- | --- | --- |
| Cero cargas | `cargas: []`, `asignaciones: []` | Empty state explícito; sin selección; HMI y simulador intactos. | No. |
| Una carga | 1 carga sin asignaciones | Cabecera/etiqueta y selección local; estado “sin asignaciones”. | No para la estructura QA; el título real sigue pendiente. |
| Siete cargas | 7 cargas, órdenes únicas | Conserva el escenario visual observado de siete paneles. | No como prueba de layout; no confirma límite de negocio. |
| Nueve cargas | 9 cargas, órdenes únicas | Prueba que el modelo no corta ni presupone siete; valida estrategia visual elegida. | Sí, para decidir la experiencia de overflow/selección. |
| Carga sin asignaciones | 1 carga, `assignmentIds: []` | Empty state por panel sin inventar totales o columnas. | No. |
| Fixture válido con asignaciones | 1+ cargas con IDs no repetidos; cada `assignmentIds` existe una vez y coincide con `cargaId`. | Asociación de presentación, orden estable y selección de fila. | Sí, para aceptar semántica real de fila/columnas. |
| Referencia inexistente negativa | `assignmentIds` o selección apunta a ID ausente deliberadamente | Diagnóstico local; no crash; no autocreación, reparación ni reasignación. | No. |
| Inconsistencia de carga negativa | `assignmentIds` contiene una asignación cuyo `cargaId` declara otra carga | Diagnóstico `assignment_declares_other_carga`; sin asociación implícita. | No. |
| Referencia repetida negativa | Un `assignmentIds` repetido deliberadamente en una carga | Diagnóstico `duplicate_assignment_reference`; sin deduplicación silenciosa. | No. |
| Identidad duplicada negativa | ID de carga o asignación repetido deliberadamente | Diagnóstico de identidad duplicada; no elegir una coincidencia arbitraria. | No. |

Los escenarios de estructura, selección segura y diagnósticos son pruebas técnicas. Los fixtures negativos se introducen exclusivamente para probar diagnósticos y no son datos de negocio aceptados. Los nombres de listas, columnas, totales, orden operativo, aviso de cambio y cualquier consecuencia de seleccionar requieren validación funcional.

## 5. Estrategia de integración de bajo riesgo

### 5.1 Archivos futuros probables

| Archivo | Cambio futuro permitido por el diseño | Límite |
| --- | --- | --- |
| `src/features/warehouseT2/warehouseT2CargaListQaModel.ts` | Tipos, fixtures sintéticos, selectores y diagnósticos puros. | Sin I/O, imports de fuentes productivas ni capturas. |
| `src/features/warehouseT2/warehouseT2CargaListQaModel.qa.ts` | Pruebas unitarias de fixtures/selectores. | No reemplaza aceptación funcional. |
| `src/features/warehouseT2/WarehouseT2WeighingHmi.tsx` | Recibir y mostrar props de carga/lista; sustituir el render fijo por colección. | Sin cambiar la captura ni acciones laterales. |
| `src/features/warehouseT2/WarehouseT2PreviewPage.tsx` | Poseer selección local y suministrar fixtures/handlers. | Conserva cuatro tabs, simulador y capturas existentes. |
| `src/features/warehouseT2/warehouseT2WeighingHmi.qa.ts` | Pruebas estructurales y de aislamiento del HMI. | No habilita flujo operativo. |

`SimulatorScaleProvider.ts`, `useScaleReadings.ts`, `weighingCalculations.ts`, `WarehouseT2PreviewCapture`, `WarehouseT2SalesOrdersQaView.tsx` y los cuatro tabs deben permanecer intactos en C.1–C.4, salvo cambios explícitamente autorizados en un incremento posterior.

### 5.2 Distribución de estado

| Ubicación futura | Responsabilidad |
| --- | --- |
| `WarehouseT2PreviewPage` | A partir de C.2, instancia de fixtures QA, estado de entrada/selección efectiva y handlers puros de selección. Reinicia todo al recargar. C.1 sólo define la resolución pura. |
| HMI / paneles de presentación | Renderizar lista recibida, emitir selección, mostrar empty state y diagnósticos. Sin crear IDs, mutar colecciones o leer fuentes externas. |
| Módulo QA puro | Resolver orden, referencias visibles y diagnósticos deterministas sobre fixtures. |
| Captura actual | Conserva sólo su estado y resumen de sesión existentes; no recibe props de carga/asignación. |

### 5.3 Alternativas pendientes para más de siete cargas

No se elegirá una sin validación funcional y revisión visual:

1. **Overflow horizontal contenido:** conserva paneles simultáneos y permite desplazamiento dentro de la banda.
2. **Ventana/paginación de paneles:** muestra hasta siete visualmente, con control explícito de siguiente/anterior.
3. **Selector de carga + paneles visibles:** conserva contexto activo pero cambia la composición de referencia.

Las tres alternativas preservan un arreglo de dominio ilimitado. Ninguna autoriza crear navegación funcional, atajos ni acciones de carga.

### 5.4 Pruebas necesarias

- Unitarias: unicidad, orden, selección válida/inválida, referencias faltantes/ambiguas, no mutación e independencia de capturas.
- HMI: cero/una/siete/nueve cargas, focus visible, estados vacíos/diagnóstico, tres balanzas visibles y bandeja de capturas sin cambios.
- Visuales: 1600×900 y 1920×1080; cabeceras y rail persistentes; overflow contenido, sin scroll general nuevo donde sea evitable.
- Aislamiento: búsqueda/QA estática contra `supabase`, `fetch(`, Graph, `localStorage`, `indexedDB`, `.insert(`, `.update(`, `.delete(` y `functions.invoke` en el módulo nuevo.

## 6. Plan incremental y criterios de aceptación

| Incremento | Objetivo y comportamiento esperado | Archivos probables | Pruebas técnicas requeridas | Dependencia funcional / autorización | STOP |
| --- | --- | --- | --- | --- | --- |
| **C.1** | Crear modelo QA puro y fixtures locales, sin integrarlo al HMI. Soporta 0/1/7/9 cargas, fixtures negativos y resolución pura de selección solicitada/efectiva. No modifica todavía estado React ni HMI. | Modelo QA nuevo y su `.qa.ts`. | Unicidad, orden, fixtures negativos, diagnóstico de referencias/identidades inconsistentes, selección inexistente o ambigua, inmutabilidad, ausencia de imports/I/O productivos. | Autorización explícita para código QA documentalmente acotado. No requiere cerrar PSD-101. | No modificar `types.ts` productivo, HMI, capturas, repositorios ni fuentes externas. |
| **C.2** | Integrar colección de cargas sintéticas en los paneles, preservando las siete regiones como caso visual, no como límite. | Preview, HMI, QA HMI, panel opcional. | 0/1/7/9; simulador de tres balanzas; tabs; bandeja de capturas y guardas existentes sin regresión. | Aceptación de REC-01 como semántica QA mínima y decisión visual provisional para >7. | Sin filas/columnas/totales funcionales ni asociación con captura. |
| **C.3** | Añadir selección contextual local de carga y asignación y diagnósticos visibles. | Preview, HMI, modelo QA y pruebas. | Selección válida, inexistente y ambigua; teclado/foco; no mutación de fixtures o capturas. | Definición funcional mínima de cambio/propuesta de carga-pedido y su aviso. | No convertir selección en permiso, reserva, movimiento ni vínculo a pedido real. |
| **C.4** | Renderizar filas sintéticas y estructura visual de asignación acordada; mantener totales como pendientes salvo contrato aprobado. | Panel de lista, modelo QA, HMI y pruebas. | Orden de filas, empty state, diagnóstico, scroll interno, revisión visual de ambas resoluciones. | Inventario funcional aprobado de títulos, columnas, relación, orden y footer de cada lista. | No implementar captura contextual, promedios, anulaciones, liquidación, permisos ni fórmulas. |

La aceptación funcional no se sustituye con QA técnica. C.1 sólo verifica aislamiento/modelado; C.2–C.4 requieren las decisiones indicadas antes de implementación. R4.2-D sigue separado y bloqueado hasta resolver PSD-101, granularidad e idempotencia de captura.

## 7. Riesgos y mitigaciones

| Riesgo | Mitigación contractual |
| --- | --- |
| Tomar siete como máximo funcional | Fixture de nueve cargas y colección dinámica obligatoria. |
| Convertir texto sintético en entidad logística | Etiquetas genéricas, sin placa/ruta/estado/permiso en interfaces. |
| Acoplar carga a captura antes de PSD-101 | Prohibición expresa de extender `WarehouseT2PreviewCapture`; pruebas de independencia. |
| Consumir datos reales por reutilización accidental | Módulo QA local sin repositorios/adaptadores/RPC y verificación de imports. |
| Tratar `Confirmado` como autorización | Ninguna interfaz incorpora elegibilidad comercial; fixture no importa pedidos reales. |
| Inventar columnas, totales o acciones | C.4 bloqueado hasta inventario funcional; placeholders y diagnósticos no calculan agregados. |
| Regresión de pesaje | Mantener sin cambios proveedor, tres balanzas, guardas, cálculos, bandeja y cuatro tabs. |

## 8. Decisiones funcionales pendientes

1. Inventario por lista: nombre, propósito, columnas, fuente, orden, entrada/salida, selección, footer y relación entre listas.
2. Máximo/simultaneidad de cargas y decisión UX para exceder siete paneles.
3. Regla exacta de propuesta y cambio de carga/pedido, incluido aviso, foco y condición de bloqueo o excepción.
4. PSD-101 asociado a A/B frente a `id_asignacion` singular; no inferir asignación compuesta ni división de pesada.
5. Contrato entre pedido aprobado, congelamiento comercial y autorización logística; `eligibleByStatus` no basta.
6. Fórmulas/cortes de totales y promedios, anulaciones, permisos, tolerancias y liquidación.

## 9. Veredicto de este documento

**READY FOR DESIGN REVIEW**

Este veredicto habilita sólo la revisión de esta propuesta de diseño QA. No habilita implementación, captura directa, persistencia ni alteración de reglas funcionales pendientes.

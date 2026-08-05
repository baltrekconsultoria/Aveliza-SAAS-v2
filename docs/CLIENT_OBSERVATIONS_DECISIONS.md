# Decisiones sobre Observaciones del Cliente — 7A.4

**Fecha:** 2026-08-05
**Rama base:** `feature/routes-cloud-foundation`
**HEAD base:** `6dfb386` — docs: definir contrato cloud de rutas
**Documento destino:** `docs/ROUTES_CLOUD_CONTRACT.md` (actualizado en 7A.4)

---

## Contexto

El responsable funcional del proyecto se encuentra temporalmente no disponible
para revisar estas decisiones en tiempo real. Para desbloquear 7B.1 —la
fundación SQL de Rutas— se asumen a continuación decisiones provisionales
respaldadas técnicamente y consistentes con el contrato Cloud existente.

Estas decisiones son provisionales: pueden corregirse mediante migraciones
posteriores y refactorizaciones puntuales. Se consideran aprobadas para el
propósito de iniciar 7B.1. Si el responsable funcional necesita revertir alguna
decisión, debe comunicarlo antes de que comience la ejecución de 7B.1.

Las decisiones que modifican el DDL de Rutas están reflejadas en
`docs/ROUTES_CLOUD_CONTRACT.md` a partir de esta misma sesión.

---

## Correo 1 — Pedidos de Compra

### A1. Buyer no completa logística

**Observación original:** El usuario Comprador no debe poder ver ni editar
granja, zona, transportista ni destino en el formulario de pedido.

**Estado:** IMPLEMENTADA.

**Decisión:** Ninguna acción adicional. La separación comercial/logística está
completa en todas las capas:
- SQL: proyecciones RPC separadas (`purchase_order_commercial_*` vs.
  `purchase_order_operational_*`); el Buyer solo puede llamar las RPCs
  comerciales.
- TypeScript: `CommercialPurchaseOrder` no expone `farmId`/`farmName`/
  `carrierId`/`destination`; solo `OperationalPurchaseOrder` los tiene.
- Permisos: `canEditPurchaseOrderLogistics = isAdmin || isProgrammer`.
- UI: `PurchaseOrderCommercialFormModal.tsx` no contiene campos logísticos;
  `PurchaseOrderLogisticsFormModal.tsx` solo es accesible con el permiso
  correspondiente.

**Impacto en 7B.1:** Ninguno.
**Checkpoint de origen:** 6C.3 / 6C.4 (completado).

---

### A2. Peso mínimo y máximo

**Observación original:** Los pesos mínimo y máximo deben ser dos campos
distintos, no un único valor seleccionado.

**Estado:** IMPLEMENTADA.

**Decisión:** Ninguna acción adicional. `requested_min_weight numeric(7,3)` y
`requested_max_weight numeric(7,3)` son columnas independientes en SQL. En
TypeScript: `requestedMinWeight` y `requestedMaxWeight`. En la UI: dos inputs
numéricos separados con validación de que mínimo ≤ máximo.

**Impacto en 7B.1:** Ninguno.
**Checkpoint de origen:** 6C.3 (completado).

---

### A3. Aves por jaba — entero entre 1 y 15

**Observación original:** La densidad de carga se expresa como aves por jaba,
debe ser un entero y debe estar entre 1 y 15.

**Estado:** IMPLEMENTADA.

**Decisión:** Ninguna acción adicional. `birds_per_crate smallint CHECK
(birds_per_crate BETWEEN 1 AND 15)` en SQL; `parseBirdsPerCrate` con
`parseCanonicalInteger` + guardia `<= 15` en TypeScript; label "Aves/jaba" en
la UI.

**Impacto en 7B.1:** Ninguno.
**Checkpoint de origen:** 6C.3 (completado).

---

### A4. Monto referencial y explicación de fórmula

**Observación original:** El monto referencial debe ser visible con su fórmula:
jabas × aves por jaba × peso mínimo × precio por kg.

**Estado:** IMPLEMENTADA (fórmula); PENDIENTE (tooltip de desglose en UI).

**Decisión asumida:**
- La fórmula es correcta en SQL (columna `generated always as`) y en el preview
  TypeScript (`calculatePurchaseOrderLinePreview`). No cambia nada en 7B.1.
- En un checkpoint UI independiente (7B.2 o posterior) se añadirá un tooltip o
  texto aclaratorio junto al campo de importe estimado: "Jabas × aves por jaba
  × peso mínimo × precio por kg".
- El label "Estimado; PostgreSQL confirmará el importe." ya existe y es
  suficiente para 7B.1.

**Impacto en 7B.1:** Ninguno. Solo cambio de UI futuro.
**Posibilidad de parche posterior:** Sí — cambio exclusivo de UI, sin migración.
**Checkpoint previsto para el tooltip:** 7B.2.

---

## Correo 2 — Rutas

### B1. Líneas iniciales: primero Macho y segundo Hembra

**Observación original:** Al abrir el formulario de nuevo Pedido, la primera
línea debe ser Pollo Macho y la segunda Pollo Hembra por defecto.

**Estado:** PENDIENTE.

**Decisión asumida:**
La solución correcta es estructural, no una comparación de nombres de producto.
Se define como futura la columna:

```sql
-- En public.products (migración independiente, no 7B.1):
ALTER TABLE public.products
  ADD COLUMN purchase_order_default_position smallint NULL
    CONSTRAINT products_default_position_positive
    CHECK (purchase_order_default_position > 0);

CREATE UNIQUE INDEX products_default_position_unique
  ON public.products (purchase_order_default_position)
  WHERE purchase_order_default_position IS NOT NULL;
```

Semántica:
- Posición `1` → primer producto predeterminado (Macho en el negocio actual).
- Posición `2` → segundo producto predeterminado (Hembra en el negocio actual).
- Configurable por Administrador; no asumida por hardcode.
- El formulario precarga solo los productos activos con posición configurada,
  en el orden indicado.
- Si no hay configuración válida, el formulario comienza con una línea vacía.

**Restricción:** No se resuelve comparando nombres ni asumiendo que un código
particular (`PROD-001`, `PROD-002`, etc.) siempre representa el mismo producto.

**Impacto en 7B.1:** Ninguno. El formulario comenzará con una línea vacía hasta
que se configure la posición en un checkpoint posterior.

**Posibilidad de parche posterior:** Sí — migración de `products`, sin tocar
`routes` ni `route_lines`.
**Checkpoint previsto:** Post-7B.2, checkpoint independiente de configuración.

---

### B2. Peso digitado manualmente

**Observación original:** Los pesos mínimo y máximo se deben poder escribir a
mano, no seleccionar de un dropdown discreto.

**Estado:** IMPLEMENTADA.

**Decisión:** Los campos `requestedMinWeight` y `requestedMaxWeight` ya son
inputs numéricos de texto libre dentro del rango configurado del producto. No
hay ni habrá selector discreto de pesos en el formulario comercial.

**Impacto en 7B.1:** Ninguno.

---

### B3. Total de jabas en lista general

**Observación original:** El total de jabas de cada Pedido debe ser visible en
la lista de Pedidos.

**Estado:** IMPLEMENTADA.

**Decisión:** `order.totalCrates` se muestra en cards mobile y tabla desktop de
`PurchaseOrderList.tsx`. El valor viene de PostgreSQL (derivado por RPC).

**Impacto en 7B.1:** Ninguno.

---

### B4. Observación visual del Programador T1

**Observación original:** Referencia visual sobre cómo el T1 ve la pantalla de
Pedidos.

**Estado:** REFERENCIA VISUAL — sin requisito estructural nuevo.

**Decisión asumida:**
Esta imagen se trata como referencia contextual. No genera un requisito
funcional adicional: no se inventan filtros, acciones ni columnas a partir de
ella. El T1 ya tiene acceso operativo a la pantalla de Compras con proyección
operativa (habilitado en 6C.4). Si el responsable funcional identifica un
requisito específico derivado de esta imagen, se registrará como observación
independiente con número propio antes de 7B.2.

**Impacto en 7B.1:** Ninguno.

---

### B5. Capacidad teórica del tráiler

**Observación original:** El tráiler tiene una capacidad máxima (en jabas) que
debe ser visible y considerada al asignar una Ruta.

**Estado:** PENDIENTE — DECISIÓN ASUMIDA.

**Decisión asumida:**
La capacidad se expresa únicamente en jabas. No se calcula desde aves ni peso.
No se agrega capacidad en aves ni kilogramos en esta fase.

En la migración de `trailers` que forma parte de 7B.1:

```sql
ALTER TABLE public.trailers
  ADD COLUMN capacity_crates integer NULL
    CONSTRAINT trailers_capacity_crates_positive
    CHECK (capacity_crates IS NULL OR capacity_crates > 0);
```

En la tabla `routes` se captura un snapshot al asignar:

```
trailer_capacity_crates_snapshot  integer  NULL
-- Copia de trailers.capacity_crates en el momento de crear/actualizar la Ruta.
-- NULL si el tráiler no tiene capacidad registrada o no hay tráiler.
```

Semántica:
- `NULL` = capacidad no registrada; no bloquea ninguna operación.
- La UI muestra la capacidad del tráiler al seleccionarlo.
- Superar la capacidad no bloquea la creación ni la edición de la Ruta.
- La RPC devuelve `route.trailer_capacity_exceeded` como warning (no excepción).
- La advertencia incluye `capacity_crates` (snapshot) y `proposed_total_crates`.
- La advertencia de capacidad es independiente de la advertencia de
  sobreasignación de Pedido (`route.overallocation`); pueden coexistir.
- No requiere confirmación independiente de la sobreasignación de Pedido.

**Impacto en 7B.1:** `ALTER TABLE trailers` + columna snapshot en `routes` +
lógica de warning en RPCs de creación y edición.

**Posibilidad de parche posterior:** Sí — si se decide agregar aves o
kilogramos, se añade columna nueva sin romper lo existente.
**Checkpoint previsto:** 7B.1.

---

### B6. Asignar Ruta desde la fila del Pedido

**Observación original:** Desde la lista de Pedidos, el T1/Administrador debe
poder iniciar la asignación de una Ruta directamente desde la fila del Pedido.

**Estado:** PENDIENTE — DECISIÓN ASUMIDA.

**Decisión asumida:**
- Cardinalidad: `purchase_order 1:N routes` (confirmada, sin cambio).
- T1 y Administrador pueden abrir el formulario de creación de Ruta desde la
  fila del Pedido en la lista o desde el modal de detalle del Pedido.
- El modal de creación de Ruta recibe `purchase_order_id` y precarga:
  proveedor, granja, carrier, destino, líneas del Pedido y
  `source_commercial_version`.
- El usuario no vuelve a seleccionar el Pedido dentro del modal.
- No se requiere navegación obligatoria a una página separada de Rutas.
- Buyer no crea Rutas.
- Se pueden crear varias Rutas para el mismo Pedido (sobreasignación
  confirmable).

**Impacto en 7B.1:** Solo afecta el shape del payload de `create_route`; la
UI es scope de 7B.2.
**Checkpoint previsto:** 7B.2 (UI de Rutas).

---

### B7. Fecha actual por defecto y orden de salida en lugar de hora

**Observación original:** Al crear una Ruta, la fecha debe ser la de hoy por
defecto y el campo de programación debe ser el orden de salida (1.ª, 2.ª, 3.ª
ruta del día), no una hora exacta.

**Estado:** CONTRADECÍA EL CONTRATO — RESUELTA.

**Decisión asumida:**
Se adopta el modelo `route_date + departure_order` en lugar de
`scheduled_departure_at`. El contrato ha sido actualizado en 7A.4 y corregido
con la restricción de fecha mínima efectiva en la revisión de 7A.4.

Resumen:
- `route_date date NOT NULL` — fecha del traslado; la UI propone la fecha
  mínima válida; el usuario puede seleccionar esa fecha o una posterior.
- `departure_order integer NOT NULL CHECK (departure_order >= 1)` — número
  ordinal de salida dentro de la jornada, global entre todas las Rutas del día.
- `UNIQUE(route_date, departure_order)` — no hay dos Rutas con el mismo orden
  en el mismo día; el número no se reutiliza aunque la Ruta quede `cancelled`
  o `annulled`.
- La RPC rechaza `route_date` anterior a la fecha actual de Lima
  (`route.route_date_in_past`).
- La RPC rechaza `route_date` anterior al `dispatch_date` del Pedido
  (`route.route_date_before_dispatch_date`).
- La fecha mínima válida para `route_date` es:
  `greatest(fecha_civil_actual_lima, purchase_orders.dispatch_date)`.
- La RPC calcula esta fecha bajo lock leyendo `dispatch_date` del Pedido
  bloqueado; la UI puede anticiparla pero no es autoridad.
- `departure_order` es editable mientras `status = 'scheduled'`.
- Conflictos de unicidad producen `route.departure_order_conflict`.
- No existe hora de salida editable por usuario.
- `scheduled_departure_at` queda eliminado como campo de input.

**Posibilidad de parche posterior:** Si el negocio requiere hora exacta en el
futuro, puede agregarse una columna `scheduled_time time NULL` sin romper
`departure_order`. Si el responsable funcional determina que `route_date` puede
ser anterior al `dispatch_date` (por ejemplo, para preparación logística previa
al despacho), la restricción puede eliminarse mediante migración sin afectar
las demás columnas.
**Checkpoint previsto:** 7B.1 (DDL) + 7B.2 (UI).

---

### B8. Sobreasignación permitida con alerta

**Observación original:** Debe permitirse programar más jabas de las pedidas,
con una advertencia de confirmación.

**Estado:** IMPLEMENTADA EN CONTRATO.

**Decisión:** El patrón `confirm_overallocation` + warning `route.overallocation`
está completamente diseñado en el contrato (sección 11). Pendiente de
implementación en SQL (7B.1) y UI (7B.2).

**Impacto en 7B.1:** Ya cubierto por el diseño existente. Fluye directamente
al SQL de 7B.1.

---

### B9. Categoría general replicada y editable por línea

**Observación original:** La categoría de precio debe poder ser distinta por
cada línea de ruta. La categoría general sirve como valor inicial para todas
las líneas.

**Estado:** CONTRADECÍA EL CONTRATO — RESUELTA.

**Decisión asumida:**
El contrato ha sido actualizado en 7A.4:

- `routes.default_price_category smallint NOT NULL CHECK (BETWEEN 1 AND 4)`:
  categoría por defecto del viaje; editable solo en `status = 'scheduled'`.
- `route_lines.price_category smallint NOT NULL CHECK (BETWEEN 1 AND 4)`:
  categoría efectiva de la línea; establecida al crear y editable en
  `scheduled`.
- Al crear la Ruta, cada línea hereda `default_price_category`.
- El usuario puede sobrescribir `price_category` en cada línea de forma
  independiente.
- Cambiar `default_price_category` puede propagar el valor a las líneas solo
  mediante acción explícita del usuario en la UI; no sobrescribe overrides
  existentes de forma silenciosa.
- La categoría efectiva de una línea es `route_lines.price_category`.
- `routes.default_price_category` es una comodidad de captura, no la autoridad.
- `price_per_kg_snapshot` permanece en `route_lines`; categoría y precio/kg son
  conceptos complementarios.
- Driver no recibe ningún dato financiero: ni `default_price_category` ni
  `route_lines.price_category`.

**Posibilidad de parche posterior:** Si se necesita un historial de cambios de
categoría por línea, se puede añadir al payload de `route_events` sin cambiar
el DDL de `route_lines`.
**Checkpoint previsto:** 7B.1 (DDL) + 7B.2 (UI).

---

### B10. Más reciente arriba

**Observación original:** Las listas deben mostrar primero los elementos más
recientes.

**Estado:** IMPLEMENTADA (Pedidos) / FORMALIZADA EN CONTRATO (Rutas).

**Decisión:**

Lista de Pedidos (ya implementada):
`dispatch_date DESC, created_at DESC, code DESC`

Lista de Rutas operativas (formalizada en contrato):
`route_date DESC, departure_order ASC, created_at DESC`

Historial de eventos de Ruta:
`occurred_at DESC, id DESC`

Mi Carga (Driver):
- Rutas activas primero (`moving`, `at_farm`, `loading`).
- Luego futuras (`scheduled`) por `route_date ASC, departure_order ASC`.
- Completadas/anuladas en historial de más reciente a más antigua
  (`route_date DESC, departure_order ASC`).

**Impacto en 7B.1:** Orden de RPCs de listado.

---

### B11. Acción Anular posterior al inicio

**Observación original:** Debe ser posible anular una Ruta que ya ha salido
(está en tránsito hacia granja, en granja o cargando), siempre que no haya
carga real confirmada.

**Estado:** CONTRADECÍA EL CONTRATO — RESUELTA.

**Decisión asumida:**
El contrato ha sido actualizado en 7A.4. Se añade el estado terminal `annulled`
y la operación `annul_route`.

Resumen:
- `annul_route` es válida desde: `moving (to_farm)`, `at_farm`, `loading`.
- No es válida desde: `scheduled`, `moving (to_destination)` (post
  `departed_farm_at`), `completed`, `cancelled`, `annulled`.
- Exige que todas las `route_lines` tengan `actual_crates = 0`.
- Exige `annul_reason` no vacío.
- Exige `expected_route_version`.
- Registra: `annulled_at`, `annulled_by`, `annul_reason`.
- Incrementa `version` exactamente una vez.
- Libera inmediatamente chofer, unidad y tráiler.
- Preserva todos los timestamps anteriores.
- No elimina la Ruta ni sus líneas.
- Representa operativamente: "fue a granja pero no cargó".

Distinción semántica:
- `cancel_route` → solo desde `scheduled`; la Ruta nunca salió.
- `annul_route` → desde estados en tránsito; la Ruta salió pero no cargó.

Códigos de dominio añadidos:
- `route.cannot_annul_after_loading` — intento desde `moving(to_destination)`.
- `route.cannot_annul_with_actual_load` — alguna línea tiene
  `actual_crates > 0`.
- `route.invalid_transition` — cubre intentos desde estados no válidos.

**Posibilidad de parche posterior:** Si el negocio requiere anular con carga
parcial, requerirá nuevo estado y lógica adicional; decisión separada.
**Checkpoint previsto:** 7B.1 (DDL + RPC).

---

### B12. No crear Rutas con Pedidos del día anterior

**Observación original:** No debe ser posible crear una Ruta para un Pedido
cuya fecha de despacho ya pasó.

**Estado:** IMPLEMENTADA EN CONTRATO (ampliada en revisión de 7A.4).

**Decisión:** El contrato (sección de elegibilidad) establece dos validaciones
de fecha sobre el Pedido y una tercera sobre la Ruta:

1. `dispatch_date >= fecha_civil_actual_lima` — Pedido no pasado
   (`route.purchase_order_in_past`).
2. `route_date >= fecha_civil_actual_lima` — Ruta no en el pasado
   (`route.route_date_in_past`).
3. `route_date >= purchase_orders.dispatch_date` — Ruta no anterior al despacho
   acordado (`route.route_date_before_dispatch_date`).

La fecha mínima efectiva para `route_date` resulta de
`greatest(fecha_civil_actual_lima, dispatch_date)`. La RPC es la autoridad;
lee `dispatch_date` del Pedido bloqueado antes de evaluar `route_date`. La UI
puede anticipar la validación sin ser la autoridad.

**Impacto en 7B.1:** Tres comprobaciones en la RPC de creación y en
`update_route` cuando cambia `route_date`; tres códigos de error diferenciados.

---

### B13. No usar recursos que estén actualmente en Ruta

**Observación original:** Un chofer, vehículo o tráiler que ya esté en una
Ruta activa no debe asignarse a otra Ruta simultánea.

**Estado:** FORMALIZADO EN CONTRATO.

**Decisión asumida:**
El contrato ha sido actualizado en 7A.4.

Estados que ocupan recursos (no disponibles para nuevas asignaciones activas):
`moving`, `at_farm`, `loading`.

Estados que no ocupan recursos:
`scheduled`, `completed`, `cancelled`, `annulled`.

Consecuencias:
- Pueden existir varias Rutas `scheduled` futuras para el mismo recurso.
- Al ejecutar `start_route`, el servidor comprueba que `driver_id`,
  `fleet_unit_id` y `trailer_id` no estén en otra Ruta en estado
  `('moving', 'at_farm', 'loading')`.
- La UI excluye o deshabilita recursos activos en la selección.
- La RPC es la autoridad final.
- Se añaden índices únicos parciales en `routes` para cada recurso donde el
  estado sea activo.
- Los índices son la defensa final frente a concurrencia.
- Una Ruta anulada libera los recursos.
- Cambiar recursos solo está permitido en `scheduled`.

Códigos: `route.driver_in_active_route`, `route.fleet_unit_in_active_route`,
`route.trailer_in_active_route`.

**Restricción:** No se detectan solapamientos de fechas futuras entre Rutas
`scheduled` en esta fase (no existe hora planificada exacta).

**Impacto en 7B.1:** Índices únicos parciales en DDL de `routes` + guardia
en `start_route`.

---

### B14. Otra lista ordenada de reciente a antiguo

**Observación original:** La lista de Rutas operativas debe mostrar primero
las más recientes.

**Estado:** FORMALIZADO.

**Decisión:** `route_date DESC, departure_order ASC, created_at DESC`. Ver B10.

**Impacto en 7B.1:** Orden de RPC de listado.

---

### B15. Driver confirma llegada a granja y destino; GPS ideal

**Observación original:** El Driver debe poder confirmar su llegada a granja y
a destino. GPS sería ideal.

**Estado:** PARCIALMENTE DISEÑADO EN CONTRATO.

**Decisión asumida:**
Las acciones del Driver ya previstas en el contrato:
- `arrive_at_farm` — Driver o T1/Admin confirma llegada a granja.
- `start_loading` — cuando corresponda al rol aprobado.
- `finish_loading_and_depart` — confirma salida de granja con carga.
- `complete_route` — confirma llegada a destino.

GPS:
- Queda registrado como mejora futura.
- No forma parte de 7B.1.
- Ninguna transición depende de GPS en esta fase.
- No se crean columnas GPS en 7B.1.

**Posibilidad de parche posterior:** Sí — columnas GPS opcionales en migración
futura sin cambiar el DDL base.
**Checkpoint previsto:** Post-7B.4.

---

### B16. Driver no ve precios ni montos

**Observación original:** La vista del chofer no debe mostrar precios por
kilogramo ni importes.

**Estado:** IMPLEMENTADA EN CONTRATO.

**Decisión:** La proyección Driver ya excluye explícitamente:
`price_per_kg_snapshot`, `default_price_category`,
`route_lines.price_category` y todos los datos financieros.
Pendiente de implementación en SQL (7B.1) y UI Mi Carga (7B.4).

**Impacto en 7B.1:** La RPC de proyección Driver no incluirá esos campos.

---

## Riesgos residuales

| # | Observación | Riesgo | Mitigación |
|---|---|---|---|
| 1 | B1 | Formulario de Pedido comienza vacío hasta configurar posición en `products` | Comportamiento seguro; el T1/Admin puede añadir líneas manualmente |
| 2 | A4 | Fórmula sin tooltip explicativo hasta 7B.2 | La nota "Estimado; PostgreSQL confirmará el importe." es suficiente para esta fase |
| 3 | B4 | Requisito oculto en imagen de referencia | Si el responsable funcional identifica algo, registrar con número propio antes de 7B.2 |
| 4 | B5 | Tráilers sin `capacity_crates` no generan warning | El operador debe registrar la capacidad; NULL es un estado válido y esperado |
| 5 | B9 | Propagación silenciosa de categoría rompe overrides por línea | La UI debe implementar propagación como acción explícita; no automática |
| 6 | B13 | Índices únicos parciales rechazan `start_route` concurrente pero no solapamientos futuros entre `scheduled` | Intencional para esta fase; sin hora planificada exacta no hay solapamiento temporal calculable |
| 7 | B11 | `annul_route` exige `actual_crates = 0`; si el Driver ya cargó parcialmente, la anulación es bloqueada | Comportamiento correcto y esperado; la carga parcial real impide anular |
| 8 | B7/B12 | La regla `route_date >= dispatch_date` es provisional; el responsable funcional podría necesitar rutas previas al despacho para preparación logística | Si se requiere, eliminar la restricción mediante migración y cambio de código de error; no afecta otras columnas |

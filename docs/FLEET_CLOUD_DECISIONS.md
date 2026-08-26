# Gestión de Flota: decisiones funcionales para la fundación Cloud

> **Historical document.** Conceptual pre-migration proposal ("no contiene SQL ejecutable") — Flota (choferes/unidades/carretas/asignaciones, incluida la reactivación que este documento no llega a cubrir) está hoy completamente implementado. For the current source of truth see [docs/FLEET.md](FLEET.md). Kept for its historical record of the four-independent-entities design decision.

## Estado del documento

Este documento registra la propuesta funcional que debe aprobarse antes de
crear migraciones de Gestión de Flota. Es una especificación conceptual: no
contiene SQL ejecutable, no modifica los modelos legacy actuales y no autoriza
la importación de datos.

La fundación Cloud se diseñará con cuatro entidades independientes:

- `drivers`;
- `fleet_units`;
- `trailers`;
- `driver_vehicle_assignments`.

Por ahora no se utilizará un modelo polimórfico `fleet_assets`.

## Base legacy auditada

La propuesta parte de estos hechos confirmados en el código actual:

- Gestión de Flota continúa siendo legacy y persiste sus maestros y relaciones
  en el navegador.
- No existe un maestro independiente de carretas.
- La entidad legacy `Unidad` contiene la carreta como un string.
- Las asignaciones guardan placas como strings y las rutas conservan nombres y
  placas como snapshots.
- Transportistas Cloud y Flota legacy no comparten todavía una identidad
  técnica.
- Mi Carga identifica actualmente al conductor por coincidencia de nombre.
- Pedidos conserva el transportista como texto, pero no almacena chofer, unidad
  ni carreta.
- Las rutas necesitan conservar snapshots históricos aunque en el futuro
  incorporen referencias UUID.
- Las semillas de choferes, unidades y carretas embebidas son datos demo o
  fallback y no deben importarse automáticamente.

Esta base describe la compatibilidad que debe preservar la migración futura; no
convierte las relaciones legacy en foreign keys ni valida sus datos como
maestros Cloud.

## Decisión arquitectónica

Las tablas independientes se adaptan mejor al modelo legacy auditado y hacen
explícita la separación entre persona, unidad motriz y activo remolcado. Esta
opción:

- permite separar tractor y remolque o contenedor;
- simplifica formularios, tipos y validaciones por entidad;
- facilita una migración gradual sin cambiar Pedidos ni Rutas;
- permite conservar referencias actuales y snapshots históricos por separado;
- reduce la complejidad inicial de las políticas RLS;
- evita introducir una abstracción polimórfica antes de confirmar otros tipos
  de activos.

La asignación predeterminada será una relación con vigencia. No representará
propiedad permanente ni la ocupación operacional de un activo durante una
ruta.

## Separación de entidades

### Drivers

`drivers` será el maestro de personas habilitadas como choferes.

- Puede existir sin unidad.
- Puede existir sin carreta.
- Puede existir sin asignaciones.
- Puede relacionarse opcionalmente con `public.carriers`.
- No almacenará una unidad o carreta predeterminada en columnas directas.
- No incluirá `profile_id` en la primera fundación.

### Fleet units

`fleet_units` representará un camión, tractor o unidad motriz.

- Será una entidad independiente.
- No contendrá `trailer_id`.
- No contendrá `driver_id`.
- Puede existir sin carreta.
- Puede existir sin asignaciones.
- Puede relacionarse opcionalmente con `public.carriers`.

No se agregarán marca, modelo, año, capacidad, GPS ni otros datos técnicos que
no fueron confirmados en el legacy.

### Trailers

`trailers` representará una carreta, remolque o contenedor transportable.

- Será una entidad independiente de la unidad motriz.
- Podrá cambiar de unidad mediante asignaciones.
- Puede existir sin asignaciones.
- Puede relacionarse opcionalmente con `public.carriers`.
- Tendrá un subtipo controlado.

Los valores conceptuales iniciales del subtipo son:

- `trailer`;
- `container`;
- `other`.

Los nombres definitivos de estos valores se revisarán antes del SQL. La
separación de la entidad `trailers` sí queda decidida.
Carreta, remolque y contenedor se tratarán inicialmente como subtipos de esta
misma entidad, no como tres maestros distintos.

### Driver vehicle assignments

`driver_vehicle_assignments` relacionará:

- un chofer obligatorio;
- una unidad motriz obligatoria;
- una carreta opcional.

La relación representará una asignación habitual o predeterminada y conservará
su vigencia e historial. No será todavía la fuente de exclusividad operacional
por ruta o franja horaria.

## Identificadores y códigos

| Entidad | Identificador técnico | Código de negocio |
|---|---|---|
| `drivers` | UUID | `DRV-###` |
| `fleet_units` | UUID | `UNT-###` |
| `trailers` | UUID | `TRL-###` |
| `driver_vehicle_assignments` | UUID | Sin código visible obligatorio |

Todos los códigos visibles serán generados exclusivamente por PostgreSQL.
Deberán ser únicos dentro de su tabla, inmutables y no reutilizables.

La implementación futura no podrá generar identificadores o códigos mediante:

- `Date.now()`;
- `Math.random()`;
- `MAX`;
- `COUNT`;
- lógica frontend.

La estrategia concreta de secuencias, triggers, concurrencia y agotamiento se
definirá y revisará en la tarea SQL correspondiente.

## Campos conceptuales mínimos

### `drivers`

| Campo | Decisión conceptual |
|---|---|
| `id` | UUID técnico |
| `code` | Código servidor `DRV-###` |
| `carrier_id` | UUID nullable hacia `public.carriers` |
| `full_name` | Nombre del chofer; no único |
| `document_number` | Documento normalizado y único globalmente |
| `license_number` | Licencia normalizada y única globalmente |
| `license_category` | Categoría de licencia |
| `phone` | Nullable |
| `email` | Nullable |
| `status` | Estado controlado |
| `valid_from` | Inicio de una vigencia cuya semántica definitiva está abierta |
| `valid_until` | Fin nullable de esa vigencia; permite vigencia abierta |
| `observations` | Nullable |
| `created_at`, `updated_at` | Auditoría temporal |
| `created_by`, `updated_by` | Auditoría de usuario |

`profile_id` queda expresamente fuera de la primera fundación.

### `fleet_units`

| Campo | Decisión conceptual |
|---|---|
| `id` | UUID técnico |
| `code` | Código servidor `UNT-###` |
| `carrier_id` | UUID nullable hacia `public.carriers` |
| `plate` | Placa normalizada y única globalmente |
| `description` | Nullable |
| `status` | Estado controlado |
| `created_at`, `updated_at` | Auditoría temporal |
| `created_by`, `updated_by` | Auditoría de usuario |

### `trailers`

| Campo | Decisión conceptual |
|---|---|
| `id` | UUID técnico |
| `code` | Código servidor `TRL-###` |
| `carrier_id` | UUID nullable hacia `public.carriers` |
| `plate` | Identificador de placa propuesto como único; nullabilidad pendiente para activos sin placa |
| `asset_type` | Subtipo controlado |
| `description` | Nullable |
| `status` | Estado controlado |
| `created_at`, `updated_at` | Auditoría temporal |
| `created_by`, `updated_by` | Auditoría de usuario |

### `driver_vehicle_assignments`

| Campo | Decisión conceptual |
|---|---|
| `id` | UUID técnico |
| `driver_id` | Referencia obligatoria a `drivers` |
| `fleet_unit_id` | Referencia obligatoria a `fleet_units` |
| `trailer_id` | Referencia nullable a `trailers` |
| `is_default` | Indica asignación habitual predeterminada |
| `is_active` | Indica si la asignación sigue abierta |
| `valid_from` | Inicio de vigencia |
| `valid_until` | Fin de vigencia nullable |
| `observations` | Nullable |
| `created_at`, `updated_at` | Auditoría temporal |
| `created_by`, `updated_by` | Auditoría de usuario |

## Estados

### Drivers

Estados maestros:

- `active`;
- `inactive`;
- `suspended`.

La propuesta es derivar la licencia vencida de `valid_until`, sin duplicarla
como estado maestro. Esta derivación solo podrá fijarse cuando se confirme que
la vigencia de `drivers` corresponde a la licencia.

### Fleet units y trailers

Estados maestros:

- `active`;
- `inactive`;
- `maintenance`.

### Assignments

El ciclo de vida se expresará con:

- `is_active`;
- `is_default`;
- `valid_from`;
- `valid_until`.

No se crearán los estados redundantes `expired`, `temporary` o `maintenance`
para asignaciones. El mantenimiento corresponde al activo, y la temporalidad o
expiración se deduce de las fechas.

### Semántica pendiente de las vigencias

En `drivers`, todavía debe confirmarse si `valid_from` y `valid_until`
representan vigencia para ejercer como chofer, vigencia documental o vigencia
contractual. La fundación SQL no debe fijar esa semántica hasta obtener
confirmación funcional. Si no representan la licencia, la fecha documental
necesaria para derivar su vencimiento deberá modelarse expresamente antes del
SQL.

En las asignaciones, `valid_until` nullable representa una vigencia abierta.
`expired` se deriva de la fecha y `temporary` se representa mediante un
intervalo de vigencia. Antes de crear restricciones o automatismos deberán
resolverse estos casos:

- `is_active = true` con `valid_until` ya transcurrido;
- `is_default = true` en una asignación cuya vigencia terminó;
- unidad o carreta que pasa a `maintenance`;
- chofer que pasa a `inactive` o `suspended`.

No se decide todavía si esos cambios cierran automáticamente una asignación,
eliminan su condición predeterminada o solo impiden nuevas selecciones.

## Cardinalidades y reglas de asignación

Las siguientes son reglas funcionales propuestas para la asignación habitual:

- Un carrier puede tener muchos drivers.
- Un carrier puede tener muchas unidades.
- Un carrier puede tener muchas carretas.
- `carrier_id` es nullable en los tres maestros.
- Un driver puede tener varias asignaciones históricas.
- Una unidad puede participar en varias asignaciones históricas.
- Una carreta puede participar en varias asignaciones históricas.
- Una asignación requiere driver y unidad.
- `trailer_id` es opcional.
- Solo puede existir una asignación predeterminada activa por driver.
- Una unidad no puede ser predeterminada simultáneamente para varios drivers.
- Una carreta no puede ser predeterminada simultáneamente para varios drivers.
- Pueden existir asignaciones vigentes no predeterminadas.
- La exclusividad operacional por fechas, horarios y rutas se resolverá al
  migrar Traslado T1.

La asignación predeterminada no convierte la unidad o carreta en propiedad
permanente del chofer.

La aplicación técnica de la exclusividad predeterminada —global, por periodos
de vigencia o únicamente entre filas `is_active`— permanece abierta. No se
afirma que una unidad o carreta no pueda participar en dos rutas simultáneas;
esa ocupación operacional pertenece a Traslado T1.

## Unicidad y normalización

Requisitos de unicidad:

- `drivers.document_number`: único globalmente;
- `drivers.license_number`: único globalmente;
- `fleet_units.plate`: única globalmente;
- `trailers.plate`: única globalmente cuando el activo tenga placa;
- cada código de negocio: único dentro de su tabla.

La desactivación no libera documentos, licencias, placas ni códigos. Los
nombres de choferes no necesitan ser únicos.

La normalización conceptual deberá contemplar:

- eliminación de espacios exteriores;
- mayúsculas para placa, licencia y documento cuando corresponda;
- comparación normalizada de documentos ignorando espacios, puntos y guiones,
  pendiente de confirmar para documentos extranjeros;
- conservación de documentos de distintas jurisdicciones sin imponer todavía
  una longitud rígida de DNI.

Antes del SQL se decidirá si el valor original se conserva para presentación y
si la unicidad utiliza una columna o una expresión normalizada. También
permanecen abiertos el tratamiento de otros caracteres y la posibilidad de
trailers o containers sin placa. Si esos activos son válidos, `plate` será
nullable y la unicidad aplicará únicamente a valores presentes.

## Borrado y conservación histórica

- No habrá DELETE funcional para ningún rol de aplicación.
- Los maestros se desactivarán.
- Las asignaciones se anularán o cerrarán mediante `is_active` y
  `valid_until`.
- Los códigos, documentos, licencias y placas no se reutilizarán.
- Las futuras rutas conservarán snapshots aunque los maestros cambien.
- La conservación histórica prevalece sobre la limpieza física de registros.

## Relación con Transportistas

`carrier_id` será una referencia UUID nullable hacia `public.carriers`.

- No se migrarán automáticamente identificadores `TR-*` legacy.
- No se resolverán relaciones por coincidencia de nombre.
- No se insertarán transportistas demo.
- Un carrier inactivo podrá conservar relaciones históricas.
- Las nuevas altas futuras deberán listar únicamente transportistas activos.
- Pedidos y Flota legacy seguirán usando su catálogo legacy hasta migrar sus
  consumidores.
- Los registros QA que puedan existir en `public.carriers` no implican una
  correspondencia con transportistas legacy.

No se crearán todavía tablas puente ni migraciones de reconciliación. La
reconciliación de datos reales requerirá revisión y aprobación manual.
También permanece abierta la regla para drivers, unidades o trailers activos
cuando su carrier pase a inactivo; no se presupone una desactivación en
cascada.

## Relación futura con Rutas

El modelo futuro de rutas deberá conservar simultáneamente referencias y
snapshots:

- `driver_id` nullable;
- `fleet_unit_id` nullable;
- `trailer_id` nullable;
- `driver_name_snapshot`;
- `truck_plate_snapshot`;
- `trailer_plate_snapshot`.

Las referencias permitirán navegación e integridad sobre los maestros actuales.
Los snapshots conservarán el hecho histórico aunque una persona cambie de
nombre, una placa sea corregida o una asignación termine.
Un snapshot ya guardado no se actualizará al renombrar o corregir un maestro.
Los strings legacy no se convertirán directamente en referencias UUID.

Esta decisión no modifica el tipo `Route` ni el flujo legacy actual.

## Relación futura con Auth y Mi Carga

- Mi Carga no deberá autorizar ni resolver identidad por nombre.
- Se necesitará una relación segura entre perfil y driver.
- `profile_id` no se incluirá en la primera fundación.
- El vínculo profile-driver tendrá diseño y revisión de seguridad separados.
- El rol `driver` no recibirá acceso RLS a los maestros durante la primera
  fundación.
- Mi Carga no se migrará hasta que exista una identidad técnica segura.
- La futura RLS no se basará en nombre, DNI ni correo.

La relación futura podría representarse con `profile_id` en `drivers`, una
tabla puente u otra relación controlada. La elección queda abierta hasta una
auditoría específica de Auth y Mi Carga.

## Semillas y datos legacy

La primera fundación:

- no insertará semillas de choferes;
- no insertará unidades demo;
- no convertirá strings de carretas en filas automáticamente;
- no importará teléfonos ni correos generados por el legacy;
- no mapeará transportistas por nombre;
- no migrará asignaciones legacy automáticamente.

Cualquier importación real necesitará inventario, reconciliación y aprobación
manual antes de modificar Cloud.

## Permisos propuestos

| Rol | SELECT | INSERT | UPDATE | DELETE |
|---|---:|---:|---:|---:|
| `administrator` | Sí | Sí | Sí | No |
| `t1_programmer` | Sí | Sí | Sí | No |
| `buyer` | No | No | No | No |
| `driver` | No | No | No | No |

RLS será la autoridad final. Los grants de acceso al Data API deberán ser
explícitos y mínimos; no se asumirá que una tabla nueva queda expuesta
automáticamente.

La futura UI deberá ocultar acciones no permitidas y también validar permisos
en sus callbacks. Ninguna comprobación frontend sustituirá a RLS.

## Fuera de alcance

- Pedidos.
- Traslado T1.
- Rutas.
- Mi Carga.
- GPS.
- Realtime.
- Perfil Auth del chofer.
- Importación de datos legacy.
- Edición del catálogo Transportistas.
- Ocupación operacional de activos.
- Conflictos horarios entre rutas.
- Tablas de mantenimiento.
- Historial mecánico.
- Archivos y evidencias.

## Plan incremental

1. Aprobar este documento.
2. Crear la fundación SQL de `drivers`, `fleet_units` y `trailers`.
3. Realizar revisión estricta y validación Cloud de los tres maestros.
4. Crear tipos, repositorios y hooks de los tres maestros.
5. Implementar vistas Cloud independientes.
6. Crear la fundación de `driver_vehicle_assignments`.
7. Implementar la UI Cloud de asignaciones.
8. Diseñar y aplicar la vinculación profile-driver.
9. Migrar Traslado T1 usando UUID más snapshots.
10. Migrar Mi Carga.
11. Migrar Pedidos en su propia fase.

Se recomienda dividir la fundación SQL en dos migraciones:

1. una migración para los tres maestros;
2. una migración posterior para asignaciones.

Esta división reduce el riesgo, permite validar primero identidades y
restricciones de maestros, y evita aprobar cardinalidades y reglas de
asignación dentro de una migración excesivamente amplia.
La primera migración no incluirá tablas, funciones ni restricciones propias de
asignaciones.

## Riesgos aceptados durante la transición

- Coexistencia temporal de Cloud y legacy.
- Datos demo todavía presentes en modo mock.
- Rutas y pedidos todavía almacenan strings.
- Todavía no existe enlace Auth-driver.
- Todavía no existe importación de datos reales.
- Las asignaciones legacy no se migran automáticamente.

Estos riesgos son temporales y deben permanecer explícitos hasta que cada
consumidor tenga una migración independiente.

## Riesgos no aceptados

- RLS o autorización basada en nombre.
- Conversión automática de snapshots en foreign keys.
- Hard delete funcional.
- Códigos generados por frontend.
- Importación automática de semillas.
- Reemplazo del catálogo legacy antes de migrar sus consumidores.
- FK obligatoria directa entre driver, unidad y trailer fuera de la tabla de
  asignaciones.
- Vinculación automática de carriers por nombre.

## Decisiones todavía abiertas

Antes de escribir SQL se deberá confirmar:

- los nombres definitivos de los subtipos de trailer;
- el catálogo definitivo de categorías de licencia;
- las reglas exactas de normalización de documentos, licencias y placas;
- si trailers o containers pueden existir sin placa y si se admiten placas
  temporales u otros identificadores para activos sin matrícula definitiva;
- si `drivers.valid_from` y `drivers.valid_until` expresan vigencia profesional,
  documental o contractual;
- si una asignación activa con `valid_until` futura se cierra automáticamente o
  mediante una operación explícita;
- el comportamiento de las asignaciones cuando un chofer queda `inactive` o
  `suspended`, o cuando una unidad o carreta pasa a `maintenance`;
- si la exclusividad predeterminada se evalúa globalmente, por vigencia o entre
  filas `is_active`;
- cómo se valida la coherencia entre el carrier del driver y el carrier de los
  activos sin convertirla en una restricción incorrecta;
- el comportamiento al desactivar un carrier con maestros activos;
- si las asignaciones no predeterminadas necesitan reglas adicionales antes de
  la migración de Traslado T1;
- si el vínculo futuro profile-driver se implementará en `drivers`, mediante
  una tabla puente o con otra relación controlada;
- el contrato de errores de dominio que consumirá el futuro repositorio;
- el procedimiento manual de reconciliación de datos reales.

Ninguna de estas decisiones autoriza a inferir relaciones a partir de nombres
o datos demo.

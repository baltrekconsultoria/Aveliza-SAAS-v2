# Fundación Cloud de maestros de Flota

> **Historical document.** Covers only the initial `drivers`/`fleet_units`/`trailers` migration, before `driver_fleet_assignments` and reactivation existed. For the current source of truth see [docs/FLEET.md](FLEET.md). Kept for its historical record of the original table/field design.

## Alcance

La migración `20260730143114_fleet_master_foundation.sql` define exclusivamente
los tres primeros maestros Cloud de Gestión de Flota:

- `public.drivers`;
- `public.fleet_units`;
- `public.trailers`.

No contiene datos, no importa registros legacy y no modifica Transportistas,
Pedidos, Rutas, Mi Carga ni el frontend. Tampoco crea asignaciones, vínculos
entre perfiles y choferes ni tablas de mantenimiento.

## Tablas y campos

### Choferes

| Columna | Tipo | Nulable | Origen o regla |
|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` |
| `code` | `text` | No | Trigger PostgreSQL, formato `DRV-*` |
| `carrier_id` | `uuid` | Sí | FK hacia `public.carriers` |
| `full_name` | `text` | No | Aplicación, 1–160 caracteres |
| `document_number` | `text` | No | Aplicación, normalizado y único |
| `license_number` | `text` | No | Aplicación, normalizado y único |
| `license_category` | `text` | No | Aplicación, 1–80 caracteres |
| `phone` | `text` | Sí | Vacío se convierte en `NULL`, máximo 40 |
| `email` | `text` | Sí | Vacío se convierte en `NULL`, máximo 254 |
| `status` | `text` | No | `active`, `inactive` o `suspended` |
| `observations` | `text` | Sí | Vacío se convierte en `NULL`, máximo 2000 |
| `created_at`, `updated_at` | `timestamptz` | No | Servidor |
| `created_by`, `updated_by` | `uuid` | Sí | `auth.uid()`; FK hacia `public.profiles` |

El nombre no es único. Documento y licencia son únicos globalmente, también
para choferes inactivos.

### Unidades de flota

| Columna | Tipo | Nulable | Origen o regla |
|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` |
| `code` | `text` | No | Trigger PostgreSQL, formato `UNT-*` |
| `carrier_id` | `uuid` | Sí | FK hacia `public.carriers` |
| `plate` | `text` | No | Normalizada, 1–40 caracteres y única |
| `description` | `text` | Sí | Vacío se convierte en `NULL`, máximo 240 |
| `status` | `text` | No | `active`, `inactive` o `maintenance` |
| `created_at`, `updated_at` | `timestamptz` | No | Servidor |
| `created_by`, `updated_by` | `uuid` | Sí | `auth.uid()`; FK hacia `public.profiles` |

Una unidad no contiene chofer, carreta, marca, modelo, año, capacidad ni GPS.

### Carretas y activos remolcados

| Columna | Tipo | Nulable | Origen o regla |
|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` |
| `code` | `text` | No | Trigger PostgreSQL, formato `TRL-*` |
| `carrier_id` | `uuid` | Sí | FK hacia `public.carriers` |
| `plate` | `text` | Sí | Normalizada; si existe es única y mide 1–40 |
| `asset_type` | `text` | No | `trailer`, `container` u `other` |
| `description` | `text` | Sí | Vacío se convierte en `NULL`, máximo 240 |
| `status` | `text` | No | `active`, `inactive` o `maintenance` |
| `created_at`, `updated_at` | `timestamptz` | No | Servidor |
| `created_by`, `updated_by` | `uuid` | Sí | `auth.uid()`; FK hacia `public.profiles` |

Una restricción `UNIQUE` normal permite múltiples placas `NULL`, pero impide
repetir cualquier placa presente. Un activo sin placa se identifica por su
código `TRL-*`.

## Códigos generados por PostgreSQL

Cada tabla usa una secuencia `bigint` independiente:

| Tabla | Secuencia | Formato |
|---|---|---|
| `drivers` | `public.driver_code_seq` | `DRV-001` |
| `fleet_units` | `public.fleet_unit_code_seq` | `UNT-001` |
| `trailers` | `public.trailer_code_seq` | `TRL-001` |

Las secuencias comienzan en 1, no usan `CYCLE` y tienen `OWNED BY NONE`.
`nextval` proporciona concurrencia segura; los huecos son válidos y los
valores no se reutilizan. El padding es un mínimo de tres posiciones, por lo
que `DRV-1000`, `UNT-1000` y `TRL-1000` no se truncan.

Los triggers `tg_drivers_assign_code()`, `tg_fleet_units_assign_code()` y
`tg_trailers_assign_code()` reemplazan siempre cualquier código recibido.
Cada uno busca el siguiente valor libre sin `MAX` ni `COUNT`, lo que soporta
una tabla restaurada por delante de su secuencia. El agotamiento de la
secuencia se transforma al contrato SQLSTATE `2200H`.

Estas funciones son `SECURITY DEFINER`, pertenecen a `postgres`, fijan
`search_path = ''`, no aceptan parámetros y no pueden ejecutarse directamente
desde roles de aplicación. Las secuencias tampoco se exponen a esos roles.

## Normalización conservadora

Antes de validar restricciones:

- `full_name` y `license_category` usan `btrim`;
- documento y licencia usan `upper(btrim(...))`;
- las placas usan `upper(btrim(...))`;
- `phone`, `email`, `observations` y descripciones vacías pasan a `NULL`;
- una placa vacía de trailer pasa a `NULL`;
- no se eliminan puntos, guiones ni espacios interiores;
- no se aplica una regex rígida de DNI ni de correo.

Los valores se almacenan ya normalizados, por lo que no se agregan índices
funcionales redundantes.

## Restricciones, unicidad e índices

Los códigos son únicos, tienen al menos tres dígitos y rechazan valores
compuestos solo por ceros. Documento, licencia y placas no vuelven a quedar
disponibles al desactivar un registro.

Además de las claves primarias y foráneas, la migración crea únicamente un
índice de `carrier_id` por tabla. No agrega índices de estado: con sus pocos
valores posibles y sin consultas Cloud medidas todavía, no existe evidencia de
que aporten selectividad suficiente.

## Relación con Transportistas

`carrier_id` es nullable y referencia `public.carriers(id)` con actualización
y borrado restringidos. No hay cascadas, políticas cruzadas ni requisito de
que el transportista permanezca activo. Así se conservan relaciones históricas.

La futura interfaz deberá ofrecer solo transportistas activos para nuevas
asociaciones. Esta fundación no reconcilia nombres o códigos legacy y no
inserta transportistas.

## Auditoría e inmutabilidad

Las funciones de normalización y auditoría son `SECURITY INVOKER`, pertenecen
a `postgres` y fijan `search_path = ''`.

- En INSERT el servidor fija timestamps y actores.
- En UPDATE conserva `id`, `code`, `created_at` y `created_by`.
- En INSERT y UPDATE actualiza `updated_at` y `updated_by`.
- `auth.uid()` identifica al actor; una operación técnica sin JWT deja el actor
  nullable según el esquema.

Los triggers de código se ejecutan alfabéticamente antes que los de
normalización/auditoría. Todos son `BEFORE`, por lo que PostgreSQL evalúa las
restricciones sobre los valores finales.

Los grants por columna impiden además que el cliente escriba UUID, código,
timestamps o actores.

## RLS y permisos

RLS está habilitado en las tres tablas y exige un perfil activo.

| Rol | SELECT | INSERT | UPDATE | DELETE |
|---|---:|---:|---:|---:|
| `administrator` | Sí | Sí | Sí | No |
| `t1_programmer` | Sí | Sí | Sí | No |
| `buyer` | No | No | No | No |
| `driver` | No | No | No | No |
| Perfil inactivo | No | No | No | No |
| `anon` / `PUBLIC` | No | No | No | No |

Las políticas reutilizan `public.is_active_user()` y
`public.current_user_role()`. No autorizan por nombre, documento, correo ni
transportista.

`authenticated` recibe `SELECT` de tabla y únicamente estas columnas de
escritura:

| Tabla | Columnas de INSERT y UPDATE |
|---|---|
| `drivers` | `carrier_id`, `full_name`, `document_number`, `license_number`, `license_category`, `phone`, `email`, `status`, `observations` |
| `fleet_units` | `carrier_id`, `plate`, `description`, `status` |
| `trailers` | `carrier_id`, `plate`, `asset_type`, `description`, `status` |

`PUBLIC`, `anon`, `authenticated` y `service_role` pierden primero todo
privilegio amplio. `service_role` no recibe una excepción nueva: cualquier uso
servidor futuro requerirá una migración revisada que conceda lo mínimo.

No se concede `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, acceso a secuencias
ni ejecución directa de funciones trigger. No existe política de DELETE.

## Ausencia de datos y compatibilidad

La migración no ejecuta INSERT de negocio ni incluye seeds. Los maestros
legacy y sus consumidores continúan intactos hasta que cada fase tenga una
reconciliación aprobada. Los códigos visibles se generan únicamente al crear
registros reales en un entorno donde la migración ya haya sido aplicada.

## Decisiones postergadas

Se resolverán en tareas separadas:

- vigencias de chofer y vencimientos documentales;
- vínculo seguro entre perfil Auth y chofer;
- asignaciones entre chofer, unidad y carreta;
- importación y reconciliación legacy;
- integración con Rutas, Pedidos y Mi Carga;
- reglas frente a transportistas inactivos;
- mantenimiento e historial mecánico.

## Aplicación y verificación futuras

Después de revisión estricta y autorización explícita:

1. confirmar que la rama aprobada y las migraciones remotas estén alineadas;
2. revisar el SQL exacto y obtener un respaldo apropiado;
3. ejecutar primero en un entorno local o QA;
4. verificar owners, restricciones, índices, funciones, triggers, RLS, grants
   de tabla/columna y ausencia de privilegios de secuencia o función;
5. probar cada rol activo e inactivo, normalización, unicidad, inmutabilidad,
   códigos superiores a 999 y concurrencia;
6. aplicar a Cloud solamente mediante el procedimiento autorizado;
7. regenerar tipos TypeScript en una tarea posterior.

Este documento no afirma que la migración haya sido aplicada a Cloud.

## Rollback conceptual

Un rollback requeriría bloquear primero nuevos usos, respaldar y reconciliar
datos dependientes, revocar accesos, eliminar políticas y triggers, y después
retirar tablas, funciones y secuencias en orden inverso de dependencias.

Ese procedimiento perdería datos de maestros y rompería futuras referencias.
No debe ejecutarse en producción sin revisión, respaldo verificado, ventana de
mantenimiento y autorización explícita. No se incluye SQL destructivo de
rollback en esta fundación.

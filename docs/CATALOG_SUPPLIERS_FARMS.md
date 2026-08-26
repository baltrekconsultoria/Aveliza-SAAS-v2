# Catálogo de Proveedores y Granjas: fundación Supabase

> **Historical document.** Pre-migration design doc — Proveedores/Granjas are now fully implemented and connected to the UI. For the current source of truth see [docs/CATALOGS.md](CATALOGS.md). Kept for its historical record of the original design rationale.

## Alcance

La migración `20260728230132_catalog_suppliers_farms_foundation.sql` crea solamente el contrato de base de datos para proveedores y granjas. No aplica cambios a Supabase Cloud, no modifica la interfaz ni `App.tsx`, no crea repositorios o hooks y no carga seeds ni datos demo.

## Modelo

`public.suppliers` y `public.farms` son entidades independientes. Un proveedor puede tener cero o varias granjas; cada granja requiere exactamente un `supplier_id` y la FK usa `ON UPDATE RESTRICT` y `ON DELETE RESTRICT`. Una granja no puede cambiar de proveedor: el trigger de auditoría restaura el `supplier_id` original en cualquier `UPDATE`, y los grants de columna tampoco lo permiten escribir.

Cada tabla tiene un UUID técnico `id`, un código de negocio, nombre, `is_active`, timestamps y actores de auditoría. `zone` es por ahora texto obligatorio en `farms`; no se crea una tabla de zonas hasta contar con un catálogo geográfico aprobado.

| Entidad | Código | Unicidad normalizada |
|---|---|---|
| Proveedor | `PROV-001`, `PROV-002`, ... | `lower(btrim(code))` y `lower(btrim(name))` globales, incluso inactivos |
| Granja | `GRAN-001`, `GRAN-002`, ... | `lower(btrim(code))` global y `(supplier_id, lower(btrim(name)))`, incluso inactivas |

La misma denominación de granja puede existir bajo dos proveedores distintos. Códigos y nombres deben venir ya recortados; los constraints rechazan texto vacío, espacios de borde y valores excesivamente largos.

## Códigos, auditoría e inmutabilidad

Las secuencias independientes `public.supplier_code_seq` y `public.farm_code_seq` generan códigos mediante `nextval`, sin `MAX(code)`, sin ciclo y sin reutilizar valores. Los huecos son esperados bajo concurrencia, rollback o un intento de inserción fallido. `lpad(..., 3, '0')` fija un mínimo de tres dígitos, por lo que `PROV-1000` y `GRAN-1000` no se truncan.

Los triggers `suppliers_assign_code` y `farms_assign_code` se ejecutan antes de los constraints y reemplazan el default provisional vacío para inserciones de aplicación. Si el trigger no pudiera ejecutarse, los checks de código rechazan el vacío. Las funciones detectan colisiones con códigos administrativos existentes y continúan la secuencia hasta encontrar uno libre. Si una secuencia bigint se agota, capturan `sequence_generator_limit_exceeded` y emiten `2200H` con un diagnóstico administrativo claro.

Solo una conexión administrativa real con `session_user = 'postgres'` puede conservar un código explícito. En una función `SECURITY DEFINER`, `current_user` se convierte en el propietario y no identifica al llamador; `session_user` conserva la identidad de conexión. Los códigos explícitos con formato `PROV-NNN` o `GRAN-NNN` adelantan la secuencia correspondiente de forma segura. No se usa `auth.uid() IS NULL` como señal administrativa.

Los triggers de auditoría fijan actores y fechas desde el servidor. En actualización preservan `id`, `code`, `created_at` y `created_by` en ambas tablas, y adicionalmente `supplier_id` en `farms`; sólo cambian `updated_at` y `updated_by` junto con los campos permitidos. Los triggers BEFORE corren alfabéticamente: asignación de código, validación de dominio y, al final, auditoría/inmutabilidad.

Las seis funciones trigger tienen owner explícito `postgres`. Las dos de código son `SECURITY DEFINER`; las cuatro de validación y auditoría son `SECURITY INVOKER`. El ownership no cambia esa semántica de ejecución, pero hace el contrato independiente del rol que aplique la migración.

## Activación y retención

No hay hard delete desde la aplicación ni política RLS `DELETE`. La baja normal usa `is_active`.

- Un proveedor activo no puede desactivarse si conserva alguna granja activa. El servidor rechaza la operación; no desactiva granjas automáticamente.
- Un usuario de aplicación no puede crear una granja bajo un proveedor inactivo.
- Reactivar una granja exige que su proveedor esté activo.
- Una granja inactiva puede permanecer ligada a un proveedor que posteriormente se inactive.
- Una conexión administrativa real como `postgres` puede preservar registros históricos controlados durante una futura importación.

La creación o reactivación de granjas toma `FOR SHARE` sobre la fila de su proveedor. Ese lock entra en conflicto con el `FOR NO KEY UPDATE` de una actualización que cambia `suppliers.is_active`, por lo que ambas operaciones se serializan sin bloquear filas de granja. La validación de desactivación consulta las granjas activas sin `FOR SHARE`: ese lock adicional sería redundante y podría producir un deadlock con una reactivación concurrente.

El contrato de errores de dominio es estable para el futuro repositorio: `PAV01` identifica que un proveedor conserva granjas activas y `PAV02` que se intentó crear o reactivar una granja bajo un proveedor existente pero inactivo. Un `supplier_id` inexistente queda a cargo de la FK real (`23503`), sin fingir un nombre de constraint. La interfaz debe mapear esos códigos a mensajes propios y no mostrar `message`, `detail` o `hint` crudos de PostgreSQL.

La validación de granjas ligadas a pedidos o rutas abiertos se añadirá cuando esas entidades migren a Supabase.

## RLS y privilegios

RLS está habilitado en ambas tablas. Todo usuario `authenticated` y activo puede leer proveedores y granjas, incluidas filas inactivas necesarias para historia y administración. Sólo un administrador activo, determinado por `public.is_admin()`, puede insertar o actualizar. No hay políticas para `anon` ni `DELETE`.

Los grants añaden defensa por columna:

| Tabla | INSERT authenticated | UPDATE authenticated |
|---|---|---|
| `suppliers` | `name`, `is_active` | `name`, `is_active` |
| `farms` | `supplier_id`, `name`, `zone`, `is_active` | `name`, `zone`, `is_active` |

`authenticated` no puede escribir UUID, código, auditoría ni `supplier_id` al actualizar. `public`, `anon`, `service_role` y `authenticated` no reciben privilegios sobre las secuencias ni `EXECUTE` directo de las funciones trigger. `service_role` conserva la decisión del proyecto de no tener acceso directo hasta que exista un caso de servidor revisado.

## Datos legacy y relación futura

Esta migración excluye expresamente todos los datos demo o fallback: Granjas del Valle, Granja San José, Suministros Avícolas S.A., `PROV-LEGACY-*`, `Sin definir`, Granja Santa Rosa y cualquier otro registro de `localStorage`.

Los pedidos y rutas no están migrados. Cuando se migren, el pedido deberá referenciar la granja seleccionada mediante UUID y validar que pertenece al proveedor correspondiente; los campos de nombre y zona podrán mantenerse como snapshots históricos inmutables. Antes de importar JSON legacy se debe reconciliar la relación plana actual proveedor–granja, sus valores fallback y sus comparaciones por nombre.

## Riesgos y rollback conceptual

Persisten riesgos de datos legacy ambiguos, especialmente nombres usados como referencias, valores `Sin definir`, códigos `PROV-LEGACY-*` y rutas con puntos de carga textuales. No deben importarse automáticamente.

Antes de crear datos o dependencias, un rollback conceptual elimina en orden inverso las políticas, triggers, funciones, índices, secuencias y tablas. Tras migrar pedidos o rutas no debe ejecutarse `DROP`; se requerirá una migración de retirada que preserve todas las referencias históricas.

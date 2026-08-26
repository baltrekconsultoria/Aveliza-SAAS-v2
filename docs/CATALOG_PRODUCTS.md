# Catálogo de Productos: fundación Supabase

> **Historical document.** Pre-migration design doc — the catalog described here is now fully implemented and connected to the UI. For the current source of truth see [docs/CATALOGS.md](CATALOGS.md). Kept for its historical record of the original design rationale and the audited legacy demo-product data.

## Alcance

La migración `20260728154710_catalog_products_foundation.sql` crea únicamente el contrato de base de datos para el maestro de productos. No aplica cambios a Supabase Cloud, no carga datos desde navegadores y no conecta la interfaz actual.

## Modelo legacy auditado

`ProductMaster` (`src/types/products.ts`) contiene `id_producto`, `producto`, `descripcion`, `pesoMin`, `pesoMax` y `activo`. Se persiste como JSON con la clave `aveliza_products_master` y el código actual genera identificadores locales `PROD-###`. Los dos registros legacy usan `LEGACY-001` y `LEGACY-002`.

Los pedidos almacenan `ProductLine.productId` pero también `name`; las rutas contienen nombres de producto. `normalizeProductLine()` resuelve primero `productId`/`id_producto` y, si falta, busca por nombre o genera un `LEGACY-###` aleatorio. Por tanto, reemplazar directamente `id_producto` por UUID rompería referencias locales y no es seguro hasta migrar pedidos y rutas con un mapeo explícito.

El formulario exige nombre, descripción y rango de pesos; redondea los pesos a dos decimales. `generateWeightOptions()` ofrece opciones desde mínimo a máximo en incrementos de 0.10 kg e incluye el máximo. Densidad, cantidad, precio y peso seleccionado pertenecen a la línea de pedido, no al maestro de producto.

La UI evita nombres **activos** duplicados al crear, editar o reactivar; sí puede conservar duplicados inactivos. El índice de nombre es por ello único solo cuando `is_active = true`, mientras que el código es único globalmente. Ambos índices usan `lower(btrim(...))`; los constraints también rechazan espacios de borde. Antes de importar datos de `localStorage`, cualquier colisión de código o nombres activos debe ser revisada por una persona.

## Esquema propuesto

`public.products` usa `id uuid` como clave técnica estable y `code text` como código de negocio/compatibilidad. Incluye `name`, `description`, `weight_min_kg numeric(7,3)`, `weight_max_kg numeric(7,3)`, `is_active`, timestamps y actores de creación/actualización.

`numeric(7,3)` conserva precisión de gramos: por ejemplo `2.600`, `3.000` y `3.100`, sin los errores de coma flotante. Su rango positivo práctico llega a `9999.999 kg`, muy por encima de los rangos actuales; no se añade un tope de negocio no confirmado. Los constraints requieren pesos positivos y `weight_min_kg <= weight_max_kg`; un `numeric` tampoco representa NaN ni Infinity. Código, nombre y descripción deben estar ya recortados, no vacíos y dentro de 64, 160 y 1000 caracteres respectivamente.

| Campo legacy | Columna Supabase | Conversión | Riesgo |
|---|---|---|---|
| `id_producto` | `code` | Copia exacta tras validar unicidad normalizada | Pedidos/rutas pueden depender de él o de nombre |
| — | `id` | UUID nuevo por fila | Nunca sustituir `productId` local sin tabla de mapeo |
| `producto` | `name` | Copia recortada | Duplicados por mayúsculas deben resolverse |
| `descripcion` | `description` | Copia recortada | Algunos valores se autocompletan en el navegador, no son canónicos |
| `pesoMin` | `weight_min_kg` | Número a `numeric(7,3)` | Los defaults del normalizador no deben asumirse como datos confirmados |
| `pesoMax` | `weight_max_kg` | Número a `numeric(7,3)` | Ídem |
| `activo` | `is_active` | Booleano directo | Inactivos deben mantenerse para historia |
| — | auditoría/timestamps | Trigger asigna servidor/actor | El cliente no puede falsificarlos |

## Permisos y RLS

La interfaz da edición, activación y eliminación solo a `administrator` (`canManageProducts()`/`isProductAdmin()`). `buyer` y `t1_programmer` pueden abrir el módulo y ver detalle; `driver` no lo ve en la navegación, pero el contrato de lectura futura requiere que pueda ver productos de sus cargas. Por ello el SELECT es para cualquier usuario autenticado y activo, y las escrituras son solo para administradores activos.

| Operación | administrator | buyer | t1_programmer | driver |
|---|---:|---:|---:|---:|
| SELECT | Sí, activo | Sí, activo | Sí, activo | Sí, activo |
| INSERT | Sí, activo | No | No | No |
| UPDATE / activar / desactivar | Sí, activo | No | No | No |
| DELETE | No por RLS | No | No | No |

RLS está habilitado y las políticas se dirigen solo a `authenticated`; `is_active_user()` cierra el acceso para perfiles inactivos y `is_admin()` exige tanto actividad como rol. `authenticated` recibe `SELECT` de tabla y `INSERT`/`UPDATE` solo sobre `name`, `description`, `weight_min_kg`, `weight_max_kg` e `is_active`; no puede escribir `code`. No existe grant para `anon`, `service_role`, `TRUNCATE` ni `DELETE`; no hay una política DELETE.

El trigger `tg_products_set_audit_fields()` fija fechas y actores desde el servidor. En INSERT asigna ambos actores al `auth.uid()`; en UPDATE preserva `id`, `code`, `created_at` y `created_by`, y actualiza `updated_at`/`updated_by`. Los grants por columna bloquean además intentos de cliente de enviar UUID, código o auditoría. Una ejecución administrativa como `postgres` puede conservar actor nulo para una futura seed o migración, sin inventar usuarios. Reutilizar solo `tg_set_updated_at()` no era suficiente porque no protege los campos de auditoría ni la inmutabilidad del UUID y del código.

## Generación e inmutabilidad de códigos

La migración `20260728172050_products_server_code_generation.sql` crea `public.product_code_seq` y el trigger `tg_products_assign_code()`. Las inserciones de aplicación reciben `PROD-001`, `PROD-002` y así sucesivamente mediante `nextval`, con al menos tres dígitos (`PROD-1000` continúa sin truncarse). No se usa `MAX(code)`, no se consulta `localStorage`, los valores no se reutilizan y los huecos son esperados por concurrencia, rollback o errores de inserción.

El trigger comprueba también códigos existentes antes de asignar uno, para saltar valores `PROD-*` que una migración administrativa haya preservado. Una sesión `postgres` puede insertar explícitamente `PROD-001`, `LEGACY-001` u otro código aprobado; cuando ese código es numérico `PROD-*`, la secuencia se adelanta para evitar recorridos innecesarios. Los usuarios autenticados no reciben privilegios de columna ni de secuencia para elegir código, y el trigger reemplaza cualquier valor que alcanzara la tabla.

`code` es inmutable tras la creación: el trigger de auditoría restaura `old.code` en cada UPDATE. La función de asignación es `SECURITY DEFINER`, propiedad de `postgres`, con `search_path` vacío y sin `EXECUTE` directo para `public`, `anon`, `authenticated` ni `service_role`; de este modo puede consumir la secuencia sin conceder `USAGE` de la secuencia a clientes. Si la secuencia bigint alcanza su límite, el trigger captura `sequence_generator_limit_exceeded` (`2200H`) y vuelve a emitir el mismo SQLSTATE con un mensaje, detalle e indicación administrativa claros.

La preservación de un código explícito está limitada a `session_user = 'postgres'`. Dentro de una función `SECURITY DEFINER`, `current_user` pasa a ser el propietario de la función (`postgres`), por lo que no sirve para distinguir al llamador. `session_user` conserva la identidad de la conexión original; una conexión de PostgREST no cumple `session_user = 'postgres'`, incluso si usa `SET ROLE`, porque ese comando cambia `current_user`, no `session_user`. No se usa `auth.uid() IS NULL`: una sesión sin JWT no es una importación administrativa. Solo una conexión administrativa real como `postgres` puede preservar códigos explícitos.

| Contexto | `session_user` | `current_user` dentro del trigger |
|---|---|---|
| Aplicación vía PostgREST | `authenticator` u otro rol de conexión | `postgres` |
| Migración conectada como postgres | `postgres` | `postgres` |

Los valores exactos de la conexión de aplicación dependen de la infraestructura, pero la condición de seguridad depende de que `session_user` no sea `postgres`.

En modo mock la generación local `PROD-###` se mantiene temporalmente porque la interfaz legacy aún usa `localStorage`. En modo Supabase la futura UI no generará ni elegirá código: enviará solamente campos editables y usará el `code` devuelto por PostgreSQL como `id_producto`.

## Activación, eliminación e IDs

`is_active` es la operación normal de baja. Un producto inactivo queda disponible para mostrar referencias históricas, pero el futuro repositorio debe filtrar activos al construir nuevos pedidos. La eliminación dura queda expresamente fuera de este bloque y deberá requerir una decisión de dominio, referencias con claves foráneas y una operación administrativa auditada; el botón legacy actual no se modifica aquí.

El UUID se usará en futuras relaciones nuevas y no puede ser modificado por un cliente después de crear el producto. `code` se mantiene como puente hasta migrar todos los `ProductLine.productId`, nombres de pedido y cargas de ruta con una tabla de correspondencia `code -> products.id`. No se deben transformar silenciosamente los JSON existentes del navegador.

## Productos demo detectados

| Código actual | Nombre | Activo | Rango detectado (kg) |
|---|---|---:|---|
| `PROD-001` | Pollo Hembra | Sí | 2.6–3.0 |
| `PROD-002` | Pollo Macho | Sí | 2.7–3.1 |
| `PROD-003` | Doble | Sí | 2.8–3.2 |
| `PROD-004` | Roja | Sí | 2.4–2.9 |
| `PROD-005` | Brasa | Sí | 1.8–2.3 |
| `PROD-006` | Brasa Hembra | Sí | 1.7–2.2 |
| `PROD-007` | Brasa Macho | Sí | 1.9–2.4 |
| `LEGACY-001` | Gallina | No | 2.2–2.8 |
| `LEGACY-002` | Gallo | No | 2.8–3.5 |

Los rangos detectados para los otros productos son defaults de cliente, no una lista oficial confirmada para sembrar datos. Por ello esta migración **no contiene seeds**. Una migración de datos posterior debe partir de un catálogo aprobado, valores de peso revisados, deduplicación y una estrategia determinista de `ON CONFLICT`.

## Riesgos pendientes y siguientes pasos

1. Los JSON de `localStorage` son por navegador y pueden diferir; no existe una fuente canónica ni una relación UUID para pedidos/rutas.
2. Pedidos y rutas todavía comparan por nombre en algunos flujos; esos nombres no son una clave estable.
3. El modelo no tiene todavía claves foráneas hacia `products`, por diseño de esta fase.
4. `service_role` fue revocado intencionalmente: aunque una clave de servicio puede omitir RLS, no debe recibir privilegios de tabla sin un caso de servidor. Migraciones usan `postgres`; una futura Edge Function deberá añadir los privilegios mínimos en una migración revisada o usar una operación dedicada.

Siguientes pasos: aplicar la migración en un entorno controlado, generar tipos desde la base real, ajustar el repositorio al `CreateProductInput` sin código, migrar datos con mapeo revisable, conectar la interfaz y ejecutar QA de autorización y referencias históricas.

## Rollback conceptual

Antes de que haya datos o dependencias, el rollback consiste en eliminar las políticas, trigger, función, índices y tabla en orden inverso. Tras adoptar productos en pedidos/rutas no debe ejecutarse un `DROP`; se requerirá una migración de retirada que preserve las referencias.

# PROJECT_SPEC.md

## 1. Resumen ejecutivo

Aveliza SaaS es una plataforma web para gestionar el abastecimiento de materia prima avícola, la planificación de traslados T1, la asignación de flota, el seguimiento de carga y la visualización de indicadores operativos.

El sistema busca reemplazar procesos manuales y dispersos por una operación centralizada, trazable y controlada.

---

## 2. Objetivos

### Objetivo general
Digitalizar y controlar el ciclo completo:

```text
Pedido → Programación → Asignación de flota → Recojo → Carga real → Entrega → Cierre
```

### Objetivos específicos
- Registrar pedidos multiproducto.
- Administrar catálogos maestros.
- Planificar una o varias rutas por pedido.
- Asignar choferes y unidades válidas.
- Diferenciar carga programada y carga real.
- Registrar diferencias por producto.
- Bloquear rutas completadas.
- Centralizar indicadores mediante Power BI.
- Migrar la operación a una arquitectura segura con Supabase y R2.

---

## 3. Alcance funcional

### Incluido
- Autenticación y roles.
- Compras de materia prima.
- Maestro de productos.
- Maestro de proveedores.
- Maestro de transportistas.
- Maestro de choferes.
- Maestro de unidades.
- Gestión de asignaciones de flota.
- Programación de rutas.
- Seguimiento de rutas.
- Sincronización de carga real.
- Historial y bloqueo.
- Power BI embebido.
- Auditoría básica.

### Fuera de alcance inmediato
- Optimización automática de rutas.
- GPS en tiempo real completo.
- Facturación electrónica.
- Integración ERP externa.
- Aplicación móvil nativa.
- Algoritmos predictivos de demanda.
- Portal público para proveedores.
- Firma digital avanzada.

---

## 4. Roles y permisos

| Módulo / Acción | Administrador | Comprador | Programador T1 | Chofer |
|---|---:|---:|---:|---:|
| Panel de control | Sí | Limitado | Sí | No |
| Crear pedidos | Sí | Sí | No | No |
| Editar pedidos permitidos | Sí | Sí | No | No |
| Ver proveedores | Sí | Sí | Sí | No |
| Administrar proveedores | Sí | No | No | No |
| Ver productos | Sí | Sí | Sí | No |
| Administrar productos | Sí | No | Según definición final | No |
| Gestionar choferes | Sí | No | Sí | No |
| Gestionar unidades | Sí | No | Sí | No |
| Gestionar flota | Sí | No | Sí | No |
| Crear rutas | Sí | No | Sí | No |
| Editar rutas programadas | Sí | No | Sí | No |
| Eliminar rutas programadas | Sí | No | Sí | No |
| Registrar carga real | Sí | No | Sí | Sí |
| Completar ruta | Sí | No | Sí | Sí |
| Ver Power BI | Sí | No | Sí | No |

---

## 5. Módulos

### 5.1 Login
- Autenticación.
- Redirección por rol.
- Cierre de sesión.
- Recuperación de sesión.

### 5.2 Panel de Control
- Pedidos.
- Rutas.
- Alertas.
- Indicadores.
- Accesos rápidos.

### 5.3 Compras MP
- Listado de pedidos.
- Filtros.
- Estados.
- Detalle expandido.
- Creación multiproducto.
- Edición según estado.

### 5.4 Productos
Campos:
- ID producto
- Producto
- Descripción
- Peso mínimo
- Peso máximo
- Estado

Reglas:
- IDs únicos.
- No duplicar nombres activos.
- Un producto usado no se elimina físicamente.
- El peso del pedido debe quedar dentro del rango.

### 5.5 Proveedores
Campos:
- ID proveedor
- Nombre
- Granja
- Zona
- Estado

Reglas:
- Solo activos aparecen en pedidos nuevos.
- Granja y zona se autocompletan.
- Un proveedor usado no se elimina físicamente.

### 5.6 Transportistas
Campos:
- ID transportista
- Nombre
- Estado

Reglas:
- Activo en verde.
- Inactivo en rojo.
- Solo activos se asignan a nuevos choferes.

### 5.7 Choferes
Campos previstos:
- ID
- Nombre completo
- DNI
- Teléfono
- Correo
- Licencia
- Categoría de licencia
- Transportista
- Estado
- Vigencia

La creación del chofer no asigna camión ni carreta.

### 5.8 Unidades
Debe administrar:
- Camiones
- Carretas
- Placas
- Capacidad
- Estado
- Vigencia o mantenimiento

### 5.9 Gestión de Flota
Relaciona:
- chofer
- camión
- carreta
- transportista
- vigencia
- estado
- predeterminada

### 5.10 Traslado T1
- Pedidos listos.
- Rutas programadas.
- Rutas en curso.
- Historial.
- CRUD de rutas programadas.
- Programación de saldo pendiente.
- **Mensaje para la granja**: generado automáticamente al cumplir `canGenerate`; editable manualmente; se copia al portapapeles. Solo accesible para Programador T1 y Administrador. Sin envío automático por ahora.

### 5.11 Programación T1
- Seguimiento operativo.
- Estado actual.
- ETA.
- Historial de eventos.
- Alertas.
- Acciones operativas.

### 5.12 Mi Carga
- Vista del chofer.
- Programado vs real.
- Observaciones.
- Confirmar carga.
- Llegada.
- Completar ruta.
- Bloqueo posterior.

### 5.13 Power BI
- Reporte público embebido.
- Botón Actualizar.
- Sin autenticación adicional.
- Sin botón para abrir en otra pestaña.

---

## 6. Flujo de pedido

### 6.1 Creación por el Comprador (Nuevo Pedido)
1. El comprador crea un pedido.
2. Selecciona proveedor (solo activos).
3. Añade uno o más productos con:
   - cantidad en jabas;
   - densidad (aves por jaba; entero 1–15);
   - peso mínimo y peso máximo (rango del producto);
   - precio por kg (definido por Compras).
4. El monto referencial se calcula automáticamente por línea:
   ```
   Monto referencial = Jabas × Densidad × Peso mínimo × Precio por kg
   ```
5. El pedido queda disponible para planificación.

**Campos que el Comprador NO captura en este formulario:**
- granja
- zona
- transportista
- destino

### 6.2 Completado por Programación T1
6. El Programador T1 (o Administrador) crea una ruta asociada al pedido.
7. En la ruta se especifican:
   - granja / punto de carga;
   - zona / origen;
   - transportista (autocompleta al seleccionar chofer);
   - destino.
8. Puede asignarse parcialmente a varias rutas.
9. Se calcula pendiente por programar y pendiente por recoger.

---

## 7. Flujo de ruta

1. El programador selecciona un pedido.
2. Selecciona productos y cantidades pendientes.
3. Selecciona un chofer.
4. El sistema autocompleta camión, carreta y transportista.
5. Configura origen, punto de carga y destino.
6. Selecciona Categoría Precio entre 1 y 4.
7. Guarda la ruta programada.
8. Puede editarla o eliminarla antes de iniciar.
9. Al iniciar pasa a ruta en curso.
10. El chofer registra cantidades reales.
11. Se calculan diferencias.
12. Al llegar al destino se completa.
13. La ruta queda bloqueada.
14. Los saldos faltantes vuelven al pedido.

---

## 8. Modelo conceptual

### Product
- id
- name
- description
- min_weight
- max_weight
- status

### Supplier
- id
- name
- farm
- zone
- status

### Carrier
- id
- name
- status

### Driver
- id
- full_name
- dni
- phone
- email
- license_number
- license_category
- carrier_id
- status
- valid_from
- valid_until

### Vehicle
- id
- plate
- type
- capacity_jabas
- capacity_kg
- status

### Trailer
- id
- plate
- capacity
- status

### DriverVehicleAssignment
- id
- driver_id
- vehicle_id
- trailer_id
- is_default
- status
- valid_from
- valid_until

### PurchaseOrder
- id
- dispatch_date
- supplier_id
- destination
- status
- created_by
- created_at

### PurchaseOrderLine
- id
- order_id
- product_id
- requested_jabas
- density (entero 1–15; aves por jaba)
- selected_weight_min
- selected_weight_max
- selected_weight (snapshot del peso usado en cálculo)
- unit_price (precio por kg; lo define Compras)

### Route
- id
- order_id
- driver_id
- assignment_id
- origin
- load_point
- destination
- departure_date
- departure_time
- eta
- price_category
- status
- locked

### RouteLoadLine
- id
- route_id
- order_line_id
- programmed_jabas
- real_jabas
- difference
- price_kg
- observation

### RouteEvent
- id
- route_id
- event_type
- event_time
- location
- notes
- created_by

---

## 9. Reglas de cálculo

### Pedido
```text
Pendiente de programar =
Cantidad solicitada - suma programada en rutas no canceladas
```

```text
Pendiente de recoger =
Cantidad solicitada - suma real confirmada
```

### Monto referencial por línea
El monto es estimado (referencial), no contractual. Fórmula confirmada:

```text
Monto referencial = Jabas × Densidad × Peso mínimo × Precio por kg
```

- El precio por kg lo ingresa el Usuario Comprador.
- El peso mínimo es el límite inferior del rango seleccionado para esa línea.
- La densidad debe ser un entero entre 1 y 15.

### Ruta
```text
Diferencia =
Real recogido - Programado
```

Una diferencia negativa devuelve saldo al pedido.

### Peso
- El peso se selecciona dentro del rango del producto.
- El mínimo es el valor por defecto.
- El incremento inicial del selector es 0.10 kg.
- El peso se guarda como snapshot (`selectedWeightMin`, `selectedWeightMax`) en la línea del pedido.

---

## 10. Reglas de bloqueo

Una ruta completada:
- no se edita;
- no se elimina;
- no cambia chofer;
- no cambia unidad;
- no cambia carga;
- no cambia Categoría Precio;
- permanece disponible en historial.

El bloqueo debe existir en frontend y backend.

---

## 11. Integración Power BI

URL pública:

```text
https://app.powerbi.com/view?r=eyJrIjoiMGMxNjAzYjctMzk1OC00MGFhLWFiZTMtZDQzMmI0NGJjNWMyIiwidCI6ImUyM2QxMDNmLWExYjAtNGUyOS1iZGU0LTQ5ZDFkNzU0NzAyMiJ9
```

---

## 12. Arquitectura técnica

### Fase actual
- Frontend con mocks y `localStorage`.

### Fase objetivo
- Supabase Auth.
- PostgreSQL.
- RLS.
- Servicios frontend.
- R2 para evidencias.
- Logs y auditoría.
- Entornos local, staging y producción.

---

## 13. Requisitos no funcionales

- Seguridad por rol.
- Integridad referencial.
- Trazabilidad.
- Responsive.
- Accesibilidad básica.
- Rendimiento aceptable en tablas.
- Manejo de errores.
- Persistencia segura.
- Compatibilidad con datos históricos.
- Build sin errores.

---

## 14. Criterios de aceptación generales

- Los roles solo ven y modifican lo permitido.
- Los pedidos admiten varios productos.
- Los productos se seleccionan desde maestro.
- Los proveedores se seleccionan desde maestro.
- Chofer y unidad están relacionados.
- Un pedido puede tener varias rutas.
- La carga real no reemplaza la programación.
- Los saldos se recalculan correctamente.
- Las rutas completadas quedan bloqueadas.
- Power BI carga sin autenticación adicional.
- La aplicación compila y funciona en el entorno definido.

---

## 15. Fases recomendadas

### Fase 0
- Revisión del repositorio.
- Branching.
- Documentación.
- Build base.

### Fase 1
- Modularización del frontend.
- Tipos y servicios.

### Fase 2
- Supabase local.
- Esquema base.
- Auth y roles.

### Fase 3
- Catálogos maestros.

### Fase 4
- Pedidos.

### Fase 5
- Flota y asignaciones.

### Fase 6
- Rutas y carga.

### Fase 7
- R2 y evidencias.

### Fase 8
- QA, staging y producción.

---

## 16. Decisiones confirmadas

| Decisión | Resolución |
|---|---|
| Fórmula del monto referencial | `Jabas × Densidad × Peso mínimo × Precio por kg` |
| Responsabilidad del precio por kg | Lo define el Usuario Comprador al crear/editar el pedido |
| Densidad | Aves por jaba; entero entre 1 y 15 |
| Campos excluidos del formulario Comprador | Granja, zona, transportista y destino los completa Programación T1 |
| Mensaje para la granja — envío | Solo copia manual por ahora; sin envío automático |
| Mensaje para la granja — acceso | Programador T1 y Administrador; Comprador y Chofer sin acceso |
| Supabase | No conectado; localStorage continúa temporalmente |

## 17. Decisiones pendientes

- Si un proveedor podrá tener varias granjas.
- Si una ruta podrá mezclar pedidos distintos.
- Política exacta para diferencias positivas.
- Frecuencia y fuente de GPS.
- Reglas de aprobación de pedidos.
- Matriz productiva definitiva de permisos.
- Canal de envío del mensaje para la granja (WhatsApp, email u otro).

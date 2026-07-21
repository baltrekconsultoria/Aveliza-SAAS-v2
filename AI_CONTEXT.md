# AI_CONTEXT.md

## 1. Proyecto

**Nombre:** Aveliza SaaS  
**Dominio:** logística, abastecimiento, transporte T1, flota y seguimiento de carga avícola.

El proyecto empezó como diseño en Stitch, fue evolucionado en Google AI Studio y ahora se desarrollará de forma productiva en Antigravity sobre un repositorio GitHub clonado localmente.

---

## 2. Estado actual

- Existe un frontend funcional basado en React, TypeScript y Vite.
- El diseño visual ya contiene múltiples módulos y flujos operativos.
- Parte de la información aún usa datos mock y `localStorage`.
- Todavía debe realizarse la migración gradual a Supabase/PostgreSQL.
- Los archivos pesados se proyectan para Cloudflare R2.
- Power BI ya se muestra mediante un enlace público embebido.
- Se deben crear y mantener las ramas `main`, `development` y `design`.

---

## 3. Arquitectura objetivo

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- Componentes estilo shadcn/ui
- Lucide React

### Backend
- Supabase
- PostgreSQL
- Supabase Auth
- Row Level Security

### Archivos
- Cloudflare R2
- URLs firmadas
- Metadatos en PostgreSQL

### Versionado
- GitHub
- `main`: estable
- `development`: integración funcional
- `design`: diseño y refinamiento visual
- `feature/*`, `fix/*`, `design/*`, `docs/*`: trabajo aislado

---

## 4. Identidad visual

- Primario: `#971D75`
- Navegación: `#76005A`
- Acentos: `#B60056`, `#E3086D`
- Fondo: `#F9F9FC`
- Cards: blanco
- Verde: correcto, activo o completado
- Rojo: error o inactivo
- Naranja: advertencia, parcial o diferencia
- Tipografía: Inter
- Radio estándar: 8 px
- Evitar azules genéricos como color principal

---

## 5. Roles

### Administrador
- Acceso total.
- Administra usuarios, catálogos, pedidos, rutas, flota y reportes.
- CRUD completo de proveedores, transportistas, productos, choferes y unidades.

### Usuario Comprador
- Crea y edita pedidos permitidos.
- Consulta productos y proveedores.
- No crea, edita, activa, desactiva ni elimina proveedores.
- No administra rutas ni flota.

### Programador T1
- Programa y edita rutas.
- Asigna choferes.
- Gestiona relación chofer–camión–carreta.
- Administra módulos operativos autorizados.
- Consulta Power BI.

### Chofer
- Consulta sus rutas.
- Registra carga real.
- Registra observaciones y diferencias.
- Confirma llegada.
- Marca ruta como completada.
- No modifica programación, pedido, unidad, transportista ni catálogos.
- No puede editar rutas completadas.

---

## 6. Módulos

- Login
- Panel de Control
- Compras MP
- Nuevo Pedido de Compra multiproducto
- Traslado T1
- Programación T1
- Gestión de Flota
- Choferes
- Unidades
- Transportistas
- Proveedores
- Productos
- Mi Carga
- Dashboard Power BI

---

## 7. Reglas de negocio principales

### Pedidos
- Un pedido puede contener varios productos.
- Un pedido puede requerir varias rutas.
- El pedido no se completa necesariamente en un solo traslado.
- Los productos solicitados se expresan principalmente en jabas.
- La densidad se registra manualmente por línea del pedido.
- Cada línea guarda un peso seleccionado dentro del rango del producto.
- No se solicitan documentos adjuntos en el formulario actual de nuevo pedido.

### Productos
Campos principales:
- `id_producto`
- `producto`
- `descripcion`
- `peso_min`
- `peso_max`
- `estado`

Productos iniciales:
- Pollo Hembra
- Pollo Macho
- Doble
- Roja
- Brasa
- Brasa Hembra
- Brasa Macho

Rangos iniciales de referencia:
- Pollo Hembra: 2.60–3.00 kg
- Pollo Macho: 2.70–3.10 kg
- Doble: 2.80–3.20 kg
- Roja: 2.40–2.90 kg
- Brasa: 1.80–2.30 kg
- Brasa Hembra: 1.70–2.20 kg
- Brasa Macho: 1.90–2.40 kg

### Proveedores
Campos:
- `id_proveedor`
- `nombre`
- `granja`
- `zona`
- `estado`

Al seleccionar proveedor en un pedido:
- se autocompleta granja;
- se autocompleta zona.

El comprador puede consultar proveedores, pero no administrar el catálogo.

### Transportistas
Campos:
- `id_transportista`
- `nombre`
- `estado`

Estado:
- Activo: verde
- Inactivo: rojo

Un chofer se relaciona con un transportista.

### Choferes
- El chofer se crea manualmente en el maestro.
- No se selecciona de una lista previa al registrarlo.
- La creación del chofer no asigna unidad.
- La asignación de unidad ocurre en Gestión de Flota.

### Gestión de Flota
Relaciona:
- chofer
- camión
- carreta
- transportista
- vigencia
- estado
- asignación predeterminada

Al seleccionar un chofer al programar una ruta:
- el camión se autocompleta;
- la carreta se autocompleta;
- el transportista se autocompleta;
- se usa la asignación activa y predeterminada.

### Rutas
Flujo:
`origen → punto de carga → destino`

Una ruta:
- pertenece a un pedido;
- puede transportar varios productos;
- puede cubrir solo parte del pedido;
- tiene Categoría Precio de 1 a 4;
- conserva carga programada y carga real por separado.

Por producto deben existir:
- solicitado;
- ya asignado;
- pendiente;
- programado en esta ruta;
- real recogido;
- diferencia;
- unidad;
- densidad;
- peso seleccionado;
- precio por kg cuando corresponda;
- observación.

Si lo real es menor que lo programado:
- se registra la diferencia;
- el saldo vuelve a quedar pendiente para otra ruta.

Cuando la ruta llega al destino y se completa:
- queda bloqueada;
- no puede editarse;
- pasa al historial;
- si tiene diferencia, queda como cerrada con diferencia.

---

## 8. Estados orientativos

### Pedido
- Borrador
- Sin ruta
- Parcial
- Programado
- En curso
- Completado
- Con diferencia
- Anulado

### Ruta
- Programada
- En movimiento
- En granja
- En carga
- En despacho
- Retraso
- Completada
- Cerrada con diferencia
- Cancelada

---

## 9. Power BI

URL pública embebida:

```text
https://app.powerbi.com/view?r=eyJrIjoiMGMxNjAzYjctMzk1OC00MGFhLWFiZTMtZDQzMmI0NGJjNWMyIiwidCI6ImUyM2QxMDNmLWExYjAtNGUyOS1iZGU0LTQ5ZDFkNzU0NzAyMiJ9
```

Reglas:
- No debe pedir inicio de sesión.
- No debe existir botón “Abrir en nueva pestaña”.
- Se mantiene el botón Actualizar.
- Debe mostrarse embebido mediante `iframe`.

---

## 10. Arquitectura de datos objetivo

Entidades previstas:

- users
- profiles
- roles
- user_roles
- products
- suppliers
- carriers
- drivers
- vehicles
- trailers
- driver_vehicle_assignments
- purchase_orders
- purchase_order_lines
- routes
- route_load_lines
- route_events
- route_evidence
- audit_logs

Relaciones relevantes:
- proveedor → granja y zona
- transportista → chofer
- chofer → asignación activa de unidad
- pedido → muchas líneas
- pedido → muchas rutas
- ruta → muchas líneas de carga
- ruta → muchos eventos
- ruta → evidencias en R2

---

## 11. Seguridad

- Supabase Auth será la identidad productiva.
- Los roles no deben depender de `localStorage`.
- RLS debe aplicarse por defecto.
- El frontend nunca usa `SUPABASE_SERVICE_ROLE_KEY`.
- Las acciones críticas se validan en base de datos/backend.
- R2 debe usar acceso privado y URLs firmadas.
- Las rutas completadas deben bloquearse también a nivel de backend, no solo en UI.
- Los archivos `.env` no se suben a Git.

---

## 12. Deuda técnica conocida

- Posible concentración excesiva de lógica en `App.tsx`.
- Uso temporal de `localStorage`.
- Tipos de datos y servicios aún deben modularizarse.
- Los mocks deben eliminarse progresivamente.
- Debe centralizarse el control de permisos.
- Debe diseñarse el esquema Supabase y sus políticas RLS.
- Falta implementar R2.
- Falta definir pruebas automatizadas.
- Se debe revisar si proveedor puede tener varias granjas en el futuro.

---

## 13. Próximos pasos

1. Verificar que el repositorio compile.
2. Crear ramas `development` y `design`.
3. Agregar documentación base.
4. Inventariar tipos, estados, componentes y uso de `localStorage`.
5. Modularizar frontend antes de conectar backend.
6. Diseñar esquema Supabase.
7. Crear migraciones.
8. Implementar Auth y roles.
9. Migrar catálogos.
10. Migrar pedidos y rutas.
11. Implementar R2.
12. Validar en staging.
13. Integrar a `main` únicamente después de QA.

---

## 14. Reglas para asistentes de IA

Antes de modificar código:
1. Leer este archivo.
2. Leer `DEVELOPMENT_RULES.md`.
3. Leer `PROJECT_SPEC.md`.
4. Revisar rama actual y estado de Git.
5. Revisar el código real.

No hacer:
- inventar archivos;
- borrar funcionalidades sin aprobación;
- modificar `main` directamente;
- introducir secretos;
- abrir RLS;
- usar mocks nuevos como solución productiva;
- reemplazar grandes módulos sin plan;
- asumir que una pantalla visual ya tiene lógica productiva.

Después de una decisión nueva:
- actualizar este archivo;
- registrar el cambio en `PROJECT_SPEC.md` si afecta alcance;
- crear un commit documental cuando corresponda.

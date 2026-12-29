# F56A.1 — base cerrada de planificación

La migración `20261211170414_f56a1_planning_foundation.sql` crea una base separada de P06 para jornadas, programas, revisiones, demanda por componente/unidad, distribuciones, asignaciones y recibos. Las referencias T1 tienen claves foráneas a rutas, líneas, compras, ítems y destinos; la fuente comercial conserva identificadores estables sin inferirlos por nombre. Cada asignación pertenece a una distribución de la misma revisión y cada recibo relaciona únicamente programas de su jornada. La clave de recibo es actor/petición.

La migración no concede acceso operacional: el esquema privado y sus tablas carecen de grants para `PUBLIC`, `anon`, `authenticated` y `service_role`, y todas las tablas tienen RLS activada sin políticas de cliente. No instala API ni escritor, ni modifica P06 o inventario. Es una base instalable cerrada, no un flujo funcional habilitado.

## Límites antes de habilitar

El futuro escritor debe bloquear y validar referencias T1 y comerciales autoritativas, actor/sesión/permisos reales y pesadas; verificar que ruta, línea, compra, ítem, destino y versión correspondan entre sí; serializar revisiones y concurrencia; impedir edición de históricos; controlar cantidades agregadas y secuencias; y guardar revisión completa, payload y recibo atómicamente. También debe comparar el payload en replays y rechazar una clave reutilizada con contenido distinto. Las claves y columnas de esta base permiten implementar esos controles, pero no los ejecutan por sí solas. No conectar clientes ni conceder acceso hasta contar con esa frontera y sus pruebas.

## Prueba y reversión

El CI `f56a1-planning-pg17.yml` aplica la migración sobre PostgreSQL 17 desechable con tablas de dependencias mínimas, ejecuta `tests/f56a1/model.sql` y verifica la reversión. No valida las relaciones comerciales ni los permisos reales del entorno alojado. La conciliación de las siete migraciones históricas sigue en el frente paralelo y debe completarse antes de cualquier instalación alojada.

Antes de revertir en un entorno autorizado: detener escritores y acceso, verificar dependencias y respaldar los datos y recibos; obtener autorización apropiada si existen datos. `tests/f56a1/rollback.sql` elimina todas las tablas y sus datos, sin `CASCADE`; una dependencia externa detendrá la reversión. Ejecutarlo únicamente en el destino verificado y comprobar que el esquema desapareció. La gestión del historial de migraciones requiere el procedimiento de la plataforma; este archivo no ejecuta `migration repair`.

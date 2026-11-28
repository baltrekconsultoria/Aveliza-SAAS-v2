# F3C: cotejo de Edge Functions — pendiente de cierre

Se consultó únicamente código desplegado y metadatos, sin invocar funciones ni leer configuración de secretos. Se comparó texto normalizado por saltos de línea con el worktree; no se supone equivalencia cuando falta cualquier archivo. La lista alojada contenía 13 funciones activas.

| Función desplegada | Resultado del cotejo y autorización relevante |
|---|---|
| `t2-permissions` | `index.ts` idéntico. Autentica con Auth y llama SQL privado con el actor autenticado; no restringe por app_role en el handler. El control T2 previo acepta AUXILIAR y concesión explícita para cualquier perfil activo. Hallazgo reproducido localmente; corrección SQL local pendiente de certificación completa. |
| `t2-inventory-pilot` | `index.ts` y `handler.ts` idénticos. Handler exige allowlist y el preflight SQL comprueba administrador activo. Prueba offline: actor sintético fuera de allowlist denegado antes del preflight. No acredita la conexión ni el SQL desplegado bajo todas las configuraciones. |
| `t2-inventory-synthetic-pilot` | Los cuatro archivos desplegados no existen en este worktree. El handler usa allowlist y el servidor firma comandos hacia `t2_inventory_qa.execute_training_command`; revisar código, ACL y controles efectivos antes de cerrar. No se da por equivalente a otro piloto. |
| `persist06-qa` | El bundle desplegado `index.js` no está presente como archivo equivalente en este worktree. Falta reconstrucción reproducible, comparación del bundle y prueba negativa de autorización/extremos privilegiados. |
| `warehouse-t2-sharepoint-qa-read` | Entrada y tres dependencias comparadas iguales; handler diferente. El handler desplegado comprueba administrador activo. Falta revisión de diferencias y prueba contra la versión exacta. |
| `warehouse-t2-sharepoint-spike` | Entrada, helper y mapping principal iguales; adaptador de órdenes diferente. La revisión preliminar del operador indica control administrador; faltan cotejo completo y prueba exacta. |
| `warehouse-t2-sharepoint-metadata-qa` | Archivos desplegados ausentes del worktree. El operador identificó control de administrador activo; falta prueba de la versión exacta. |
| `admin-invite-user` | Entrada idéntica; exige administrador activo y admite cuatro roles previos, no `net09_viewer`. No usar roles temporales para el alta. |
| `admin-create-driver-user` | Entrada desplegada ausente. El operador identificó control de administrador activo; falta contraste con su corte versionado y prueba exacta. |
| `r2-access` | Entrada y helper iguales; lectura depende de RLS `file_assets`. La prueba F3A cubre el predicado SQL con archivo ficticio, no toda la ejecución Edge. |
| `r2-upload-init` y `r2-upload-finalize` | Entradas iguales, helper R2 desplegado diferente del worktree. Delegan en `file_asset_can_upload`/`file_asset_can_finalize`; F3A prueba denegación SQL, no firma R2 ni versiones exactas del helper. |
| `r2-health` | Entrada igual, helper R2 diferente. El operador identificó control de administrador activo; falta prueba de la versión exacta. |

El cotejo no prueba la configuración efectiva de flags, allowlists o credenciales ni reemplaza pruebas de los comandos firmados. Hasta resolver los puntos pendientes no se acredita que el perfil dedicado tenga exclusivamente las dos lecturas NET-09. No se modificaron ni desplegaron Edge Functions.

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

## F3C.2 — evidencia adicional y límites

El código desplegado fue obtenido por un canal administrativo de solo lectura; los hashes siguientes son SHA-256 del texto UTF-8 inspeccionado, no del archivo comprimido del proveedor. `t2-permissions` v49, `index.ts`: `fd98c59afa434179e4b77e9619385eba687f3e8520ae5127bd1d84010b5d720f` (igual al worktree). `t2-inventory-synthetic-pilot` v34: `index.ts` `f199ec8a635ff2fcfe5264d781f0d67185ef7e7fc1c7a1ff42d9ee642b78f84c`, `assertion.ts` `6a468c28aa890f0ebac3b9326e39109af00e9ae7f6ebfe0c495aed2feb242be9`, `handler.ts` `6c1e5d41c09d8d55171bf47f257b6658caf6371e75fd156d864cd77579ca90d7`, `adapter.ts` `8fc671b8b22d78fbcdabdc70a338ca4baa4cf14185d32fe9fac3ef9a402cc075`; no se hallaron sus cortes en las referencias Git locales. `persist06-qa` v22, bundle `index.js`: `10be430c3be9eff67a31fc83a7400f98a288aae4ab43920ec93cfde5783008d3`; contiene el runtime P06 versionado, pero no está acreditada su equivalencia reproducible completa. No se incorporaron los bundles.

El verificador alojado `t2_inventory_qa.hosted_session_eligible`, definición MD5 `2eb76001a4c0afdf772c7b8c90fb540e`, exige administrador activo y sesión válida; se preparó una prueba directa de su cuerpo exacto para administrador y perfil NET-09, sin afirmar que cubra el handler completo. En P06 se identificaron tres verificadores firmados que aceptaban perfiles activos sin excluir el perfil dedicado: la candidata incorpora exclusión puntual y pruebas con firmas, sesiones y asociaciones sintéticas. T2 impide nuevas asignaciones AUXILIAR y uso de certificaciones históricas para una nueva carga tras convertir el revisor; conserva la revocación y los registros históricos. Persisten pendientes las pruebas completas de Edge exactas, Storage/R2 y las diferencias de SharePoint; los controles SQL no sustituyen dichas pruebas.

Storage local real: [run 46094621090](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46094621090) verifica un objeto privado de referencia de granja con asociación histórica de conductor: lectura de administrador permitida y lectura/escritura del perfil dedicado denegadas. Esta prueba no certifica R2, todos los buckets ni los handlers Edge.

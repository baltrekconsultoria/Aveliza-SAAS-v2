# R7 y SharePoint QA · Integración local

El preview integrado se ejecuta con `node scripts/qa/r7-integrated-preview.mjs` después de compilar los tres builds. Sirve el R7 sintético en `/`, HW01 en `/qa-hardware/` y las fixtures comerciales en `/qa-sharepoint/`. Los tres montajes usan activos dedicados. El servidor local bloquea solicitudes de conexión del navegador, incluido el conector físico. HW01 muestra OFFLINE en el preview integrado. El build live se prueba por separado con Auth y Edge interceptados. El preview integrado sirve exclusivamente la variante de fixtures.

## Matriz de primera lectura real

| Dependencia | Estado | Evidencia o paso pendiente |
| --- | --- | --- |
| Proyecto Supabase QA | NO-GO | Confirmar la referencia exacta y que Auth y la tabla de perfiles corresponden a ese ambiente. El spike histórico no acredita un proyecto aprobado para este piloto. |
| Identidad de prueba | NO-GO | Confirmar un administrador activo y su inclusión explícita en el backend QA. |
| Credenciales y permisos Microsoft | NO-GO | El propietario debe confirmar vigencia y permiso mínimo de lectura sobre ambas listas. La evidencia histórica es diagnóstica. |
| Sitio y listas | GO documental | `AVELIZA_APPS`, `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`. Confirmar el tenant y los IDs efectivos en el ambiente aprobado. |
| Índices de Title | NO-GO | Confirmar los IDs de columna y el índice en ambas listas. El endpoint verifica `indexed: true` antes de consultar los ítems. |
| Origen HTTPS protegido | NO-GO | Acordar origen privado y exacto para CORS, separado del standalone público. El preview HTTP local contiene fixtures. |
| Restricciones de Graph | GO en simulación | GET sobre Graph, igualdad acotada, sin recorrer continuaciones. Falta acreditar en el sitio aprobado la ejecución del filtro indexado. |
| Configuración y despliegue QA | NO-GO | Endpoint separado verificado localmente. Requiere autorización y configuración por el propietario del entorno. |
| Autorización específica de lectura | NO-GO | El alcance acordado funcionalmente todavía requiere permiso explícito para una ejecución positiva. |

El primer paso es acordar con los propietarios el proyecto QA, el origen HTTPS, la identidad activa y un ID de cabecera autorizado, y confirmar la vigencia de permisos y los índices. Con autorización explícita, desplegar y configurar el endpoint separado, probar 401/403 y ejecutar un único GET positivo con un máximo de un pedido y veinte candidatos de detalle. El piloto no requiere compartir valores de credenciales en la conversación. [Contrato y configuración del endpoint](WAREHOUSE_T2_SHAREPOINT_QA_READ.md)

[Microsoft Graph List items](https://learn.microsoft.com/en-us/graph/api/listitem-list?view=graph-rest-1.0) · [Microsoft Graph columnDefinition](https://learn.microsoft.com/en-us/graph/api/resources/columndefinition?view=graph-rest-1.0) · [Supabase Auth getUser](https://supabase.com/docs/reference/javascript/auth-getuser)

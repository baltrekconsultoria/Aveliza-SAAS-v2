# R7 y SharePoint QA · Integración local

El preview integrado se ejecuta con `node scripts/qa/r7-integrated-preview.mjs` después de compilar los tres builds. Sirve el R7 sintético en `/`, HW01 en `/qa-hardware/` y el acceso protegido en `/qa-sharepoint/`. Los tres montajes usan activos dedicados. El preview bloquea las conexiones del funcional y de HW01, que muestra OFFLINE. La página protegida limita las conexiones al origen Supabase configurado en el build. Para una revisión de fixtures sin red, usar `--sharepoint-fixtures` tras compilar ese modo explícito. [Comandos de compilación y de navegador](WAREHOUSE_T2_SHAREPOINT_QA_READ.md#desarrollo-y-pruebas)

## Matriz de primera lectura real

| Dependencia | Estado | Evidencia o paso pendiente |
| --- | --- | --- |
| Proyecto Supabase QA | NO-GO | Referencia técnica de Aveliza identificada: `tvwjtuotawpamkgtiote`. Pendiente confirmar clasificación, titularidad y autorización del ambiente, y verificar la correspondencia de Auth y la tabla de perfiles. |
| Identidad de prueba | NO-GO | Confirmar un administrador activo y su inclusión explícita en el backend QA. |
| Credenciales y permisos Microsoft | NO-GO | El propietario debe confirmar vigencia y permiso mínimo de lectura sobre ambas listas. La evidencia histórica es diagnóstica. |
| Sitio y listas | GO documental | `AVELIZA_APPS`, `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`. Confirmar el tenant y los IDs efectivos en el ambiente aprobado. |
| Índices de Title | NO-GO | Confirmar los IDs de columna y el índice en ambas listas. El endpoint verifica `indexed: true` antes de consultar los ítems. |
| Origen HTTPS protegido | NO-GO | Acordar origen privado y exacto para CORS, separado del standalone público. El preview HTTP local sirve por defecto el acceso protegido. |
| Restricciones de Graph | GO en simulación | GET sobre Graph, igualdad acotada, sin recorrer continuaciones. Falta acreditar en el sitio aprobado la ejecución del filtro indexado. |
| Configuración y despliegue QA | NO-GO | Endpoint separado verificado localmente. Requiere autorización y configuración por el propietario del entorno. |
| Autorización específica de lectura | NO-GO | El alcance acordado funcionalmente todavía requiere permiso explícito para una ejecución positiva. |

El primer paso es acordar con los propietarios el proyecto QA, el origen HTTPS, la identidad activa y un ID de cabecera autorizado, y confirmar la vigencia de permisos y los índices. Con autorización explícita, desplegar y configurar el endpoint separado, probar 401/403 y ejecutar un único GET positivo con un máximo de un pedido y veinte candidatos de detalle. El piloto no requiere compartir valores de credenciales en la conversación. [Contrato y configuración del endpoint](WAREHOUSE_T2_SHAREPOINT_QA_READ.md)

[Microsoft Graph List items](https://learn.microsoft.com/en-us/graph/api/listitem-list?view=graph-rest-1.0) · [Microsoft Graph columnDefinition](https://learn.microsoft.com/en-us/graph/api/resources/columndefinition?view=graph-rest-1.0) · [Supabase Auth getUser](https://supabase.com/docs/reference/javascript/auth-getuser)

## Cierre de dependencias para el piloto de un pedido · 19/11/2026

El equipo confirmó que existe un proyecto Supabase activo con `warehouse-t2-sharepoint-metadata-qa` v1 desplegada y `verify_jwt` habilitado. En el cierre local se identificó `tvwjtuotawpamkgtiote` como referencia técnica del proyecto Aveliza. La clasificación como QA y la autorización de uso o despliegue siguen pendientes. El propietario debe confirmar si la función metadata-only v1 está desplegada en esa referencia y si corresponde al código revisado en el worktree `Aveliza-SAAS-v2-p0-graph-metadata-only01`. El lector comercial `warehouse-t2-sharepoint-qa-read` sigue pendiente de autorización de despliegue.

### Comprobación de esquema con la función de metadatos

1. El propietario del ambiente confirma la referencia exacta de Supabase, la identidad del administrador activo y el alcance de la ejecución. El responsable de Microsoft/SharePoint confirma el tenant, el sitio, las listas y los permisos vigentes de la aplicación. Puede utilizarse una exportación de metadatos ya autorizada y vigente del mismo entorno.
2. Tras autorizar esta fase, ejecutar un único GET sin parámetros con el JWT del administrador. El código local solo consulta sitio, listas y columnas. Su límite es 12 GET a Graph y 60 segundos, con paginación restringida al esquema y sin rutas de elementos. Conservar por un canal privado el resultado técnico, la fecha y la versión de la función, sin adjuntar JWT, credenciales ni datos comerciales.
3. Exigir HTTP 200 y `metadata_complete: true`. Comparar `site.id` y los IDs y nombres de las dos listas con los valores aprobados. En cada lista debe aparecer exactamente una columna con `name: Title`, su ID y `indexed: true`. Un índice ausente, falso o indeterminado impide utilizar el lector actual.
4. Comparar nombres internos exactos y tipos con la siguiente tabla. Revisar `missing`, `diagnostics` y las facetas disponibles. Registrar campo, tipo esperado, tipo observado y decisión. Los diagnósticos de fechas, vendedor, zona u otros campos fuera de la tabla no determinan el alcance de este piloto.

| Lista | Campos seleccionados | Contrato esperado |
| --- | --- | --- |
| `TBR_CLIENTES` | `Title`, `cliente`, `Estado_venta` | Texto o elección simple expuesta como cadena, con `Title` de texto e indexado. |
| `TBR_CLIENTES_DETALLE` | `Title`, `cliente`, `Producto0`, `Ave`, `Proveedor`, `unidades` | Texto o elección simple expuesta como cadena, con `Title` de texto e indexado. |
| `TBR_CLIENTES_DETALLE` | `cantidad`, `cantidadhembra`, `cantidadmacho` | Metadato `number`. Confirmado. |
| `TBR_CLIENTES_DETALLE` | `Cantidad_confirmada`, `Hembra_Confirmado`, `Macho_confirmado` | Metadato `number`. Preventa. |

La versión local publica el ID, nombre interno, tipo e índice de cada columna incluida. Si la respuesta desplegada omite alguno, el administrador puede completar la evidencia desde un inventario de esquema aprobado. La función publica la categoría `choice` sin la configuración necesaria para acreditar por sí sola la cardinalidad. El dueño de la lista confirma que las elecciones utilizadas son simples. `metadata_complete` acredita fin de paginación del esquema. La unicidad de un `Title`, los valores enviados por Graph y los permisos efectivos del lector comercial se verifican en sus fases autorizadas.

### Ficha de autorización comercial

| Dato | Alcance propuesto |
| --- | --- |
| Proyecto y ambiente | Referencia técnica de Aveliza `tvwjtuotawpamkgtiote`, con propietario, clasificación QA, autorización del ambiente y origen HTTPS exacto pendientes de confirmar. |
| Identidad y aprobación | Un administrador Supabase activo y explícitamente permitido. El propietario Supabase autoriza el uso del entorno y el despliegue. El propietario de Microsoft/SharePoint y el responsable de los datos autorizan las listas, el pedido y el alcance de candidatos. |
| Función y fuente | `warehouse-t2-sharepoint-qa-read`, en el ambiente aprobado. Sitio `AVELIZA_APPS`, listas `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`. |
| Pedido | Un ID numérico de ítem Graph elegido por el dueño de los datos y configurado en el backend. Pendiente de selección. |
| Límite de consulta | Una ejecución, hasta cinco GET de Graph. Dos son de índices. Los otros solicitan una cabecera por ID, hasta dos candidatos de cabecera con ID y `Title` para comprobar unicidad y hasta 20 candidatos de detalle de la primera página. Sin seguir continuaciones. |
| Respuesta | Hasta una cabecera y 20 líneas asociadas, con IDs técnicos, campos de la tabla, procedencia, cobertura y diagnósticos. Se conserva el cero frente a `null`, se señalan tipos inválidos y se mantiene separado confirmado de preventa. Ante cabecera ambigua se muestra «Sin asociación acreditada» y no se consulta el detalle. |
| Protección | JWT validado por Supabase Auth, perfil con sesión de usuario, administrador activo en la lista explícita, CORS de origen exacto, `Cache-Control: no-store` y credenciales Microsoft en el backend. Graph solo recibe GET. Correcciones en memoria que se pierden al recargar. Sin escrituras ni almacenamiento comercial del lector. |

El filtro de Graph puede devolver candidatos con un `Title` distinto del literal. El lector descarta esos candidatos de la respuesta y solo informa su recuento. En detalle, el backend recibe los campos seleccionados antes del descarte. El alcance autorizado debe incluir ese paso. Si solo se permite que el backend reciba campos comerciales de líneas ya acreditadas, el lector actual queda en NO-GO. Una alternativa para revisión futura sería consultar primero solo ID y `Title` y después recuperar por ID únicamente las líneas acreditadas, con un presupuesto nuevo explícito.

Si falta un índice, el lector actual falla antes de leer la cabecera con `title_index_unverified` cuando Graph devuelve una definición que no lo acredita. La cabecera por ID es técnicamente viable como piloto separado de solo cabecera y requiere un cambio y una aprobación propios. Para entregar detalle, el propietario puede acreditar los índices necesarios o una clave de asociación indexada y documentada. Estas opciones requieren revisión aparte. No se propone un escaneo de listas ni relajar el filtro.

**Decisión al cierre.** NO-GO para ejecución remota en esta fase. La acción mínima es confirmar al propietario, la clasificación y autorización del ambiente y la identidad permitida, y obtener autorización para una comprobación de metadatos o recibir una exportación aprobada. Antes de la primera consulta comercial siguen pendientes la revisión de Alexis, la acreditación del esquema y de los índices `Title`, los permisos vigentes de la aplicación para las dos listas, el origen HTTPS protegido, la aprobación de configuración y despliegue, las pruebas de 401/403 en el ambiente aprobado y la autorización explícita del pedido y los candidatos.

## Acceso Supabase del candidato local

| Punto de partida del piloto | Estado y acción |
| --- | --- |
| Referencia técnica de Supabase | `tvwjtuotawpamkgtiote`. Registrada aquí como identificación documental. Confirmar clasificación QA, propietario, URL HTTPS autorizada y correspondencia con la función metadata-only v1 antes de compilar con valores reales. `Aveliza-SAAS-v2` en `supabase/config.toml` identifica la configuración local. |
| Verificación de una cuenta existente | El propietario consulta Auth Users en el proyecto aprobado, confirma que la identidad existente puede usar correo y contraseña y coteja su UUID con `public.profiles.id`, `is_active = true`, `role = administrator` y `WAREHOUSE_T2_QA_ALLOWED_USER_IDS` del lector candidato. La persona inicia sesión por sí misma en el origen aprobado. Registrar únicamente el resultado de las comprobaciones por canal privado. |
| Variables públicas | `VITE_SUPABASE_URL` con el origen HTTPS del proyecto aprobado y `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave `sb_publishable_` del mismo proyecto. Usar una configuración local ignorada o el entorno de compilación. El modo protegido es el predeterminado y funciona independientemente de `VITE_AUTH_MODE`. Las credenciales Microsoft se configuran únicamente en el backend previa autorización. |
| Endpoint comercial | `warehouse-t2-sharepoint-qa-read` existe localmente y está pendiente de autorización de despliegue. Cada solicitud verifica JWT contra Auth, UUID en allowlist y perfil administrador activo antes de contactar a Microsoft. Los rechazos y el presupuesto Graph se verificaron con transporte simulado. |
| Microsoft y SharePoint | Confirmar vigencia de credenciales de aplicación, tenant, sitio `AVELIZA_APPS` y acceso de lectura a `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`. Confirmar IDs efectivos de sitio, listas y columnas. |
| Índices y asociación | Índices `Title` pendientes de acreditar en las dos listas del ambiente aprobado. Exigir definición única e `indexed: true` para cada ID de columna. La igualdad literal y la comprobación acotada de unicidad siguen siendo obligatorias para traer detalle. |
| Revisión de Alexis | Validar clasificación y alcance de los datos y candidatos, proyecto y origen, controles de perfil y allowlist, visibilidad del propio perfil mediante RLS, límites, retención, registros y evidencia. Someter a revisión los cambios de estos controles, la configuración de acceso y cualquier propuesta de ampliar campos, listas, número de pedidos o retención. |
| Aprobación superior | El propietario de Supabase autoriza por separado la configuración y el despliegue. Nuevos permisos, consentimiento o ampliación de acceso Microsoft requieren a los directivos y al cliente según sus atribuciones. El dueño de los datos autoriza el pedido y los candidatos exactos. Roberto valida la definición funcional de los campos y la asociación. |

1. **Metadata-only.** Obtener autorización para consultar la función existente o recibir una exportación aprobada. Confirmar su versión y su contrato según «Comprobación de esquema con la función de metadatos» de esta ficha. Para la consulta, usar un único GET a `/functions/v1/warehouse-t2-sharepoint-metadata-qa` en el proyecto aprobado, sin cuerpo ni parámetros, con el JWT de usuario en `Authorization: Bearer …` y la clave pública del proyecto en `apikey` si la requiere el gateway. Guardar el resultado técnico por canal privado y acreditar índices, tipos y alcance de permisos antes de preparar una lectura.
2. **Primera lectura de un pedido.** Con aprobación expresa del despliegue, configurar el lector en el entorno autorizado con el origen HTTPS, el UUID permitido y un solo ID numérico de cabecera. Verificar 401 sin sesión o con JWT vencido y 403 con una identidad autenticada fuera de la allowlist. Con la autorización específica de lectura y el esquema acreditado, la persona autorizada inicia sesión, pulsa **Consultar pedidos autorizados** una vez y verifica la procedencia, la cobertura y los diagnósticos. El presupuesto de ese pedido es hasta cinco GET de Graph y hasta 20 candidatos de detalle. Registrar resultado técnico y conteos. Cerrar sesión al concluir.

**Privacidad del navegador.** El SDK mantiene el estado Auth y los tokens en memoria. El cliente QA desactiva la persistencia, la detección de sesión por URL y la renovación automática. La vista vence al expirar el JWT aceptado. React mantiene el snapshot y las correcciones en memoria. La recarga exige iniciar sesión nuevamente. El cierre, el cambio de sesión y los rechazos 401/403 limpian la vista y cancelan consultas pendientes. Cada nueva consulta vuelve a comprobar la autorización en el servidor y descarta el snapshot anterior antes de solicitar otro. Una revocación remota se refleja en la siguiente consulta o cuando venza el JWT aceptado. Las correcciones se descartan con la vista y carecen de una ruta de envío.

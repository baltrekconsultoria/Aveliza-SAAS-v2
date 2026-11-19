# R7 y SharePoint QA · Integración local

El preview integrado se ejecuta con `node scripts/qa/r7-integrated-preview.mjs` después de compilar los tres builds. Sirve el R7 sintético en `/`, HW01 en `/qa-hardware/` y el acceso protegido en `/qa-sharepoint/`. Los tres montajes usan activos dedicados. El preview bloquea las conexiones del funcional y de HW01, que muestra OFFLINE. La página protegida limita las conexiones al origen Supabase configurado en el build. Para una revisión de fixtures sin red, usar `--sharepoint-fixtures` tras compilar ese modo explícito. [Comandos de compilación y de navegador](WAREHOUSE_T2_SHAREPOINT_QA_READ.md#desarrollo-y-pruebas)

## Matriz de primera lectura real

| Dependencia | Estado | Evidencia o paso pendiente |
| --- | --- | --- |
| Proyecto Supabase QA | NO-GO | Referencia técnica de Aveliza identificada: `tvwjtuotawpamkgtiote`. Pendiente confirmar clasificación, titularidad y autorización del ambiente, y verificar la correspondencia de Auth y la tabla de perfiles. |
| Identidad de prueba | NO-GO | Confirmar un administrador activo y su inclusión explícita en el backend QA. |
| Credenciales y permisos Microsoft | NO-GO | El propietario debe confirmar vigencia y permiso mínimo de lectura sobre ambas listas. La evidencia histórica es diagnóstica. |
| Sitio y listas | GO documental | `AVELIZA_APPS`, `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`. Confirmar el tenant y los IDs efectivos en el ambiente aprobado. |
| Índices de Title | GO de metadatos | El inventario confirmó `indexed: true` en ambas listas. Cotejar los IDs concretos de columna con la configuración del lector, que vuelve a verificar el índice antes de consultar ítems. |
| Origen HTTPS protegido | NO-GO | Acordar origen privado y exacto para CORS, separado del standalone público. El preview HTTP local sirve por defecto el acceso protegido. |
| Restricciones de Graph | GO en simulación | GET sobre Graph, igualdad acotada, sin recorrer continuaciones. Falta acreditar en el sitio aprobado la ejecución del filtro indexado. |
| Configuración y despliegue QA | NO-GO | Endpoint separado verificado localmente. Requiere autorización y configuración por el propietario del entorno. |
| Autorización específica de lectura | NO-GO | El alcance acordado funcionalmente todavía requiere permiso explícito para una ejecución positiva. |

El primer paso es acordar con los propietarios el proyecto QA, el origen HTTPS, la identidad activa y un ID de cabecera autorizado, confirmar la vigencia de permisos y cotejar los índices. Verificar la proyección en el proveedor y revisar los cambios concurrentes. Con autorización explícita, desplegar y configurar el endpoint, probar 401/403 y ejecutar un único GET positivo para un pedido, con hasta veinte candidatos de detalle y cinco lecturas comerciales por ID. [Contrato y configuración del endpoint](WAREHOUSE_T2_SHAREPOINT_QA_READ.md)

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
| Límite de consulta | Un único ID de cabecera. Hasta 11 GET a Graph: dos índices, una cabecera, dos comprobaciones de unicidad con hasta dos candidatos cada una, una página de hasta 20 candidatos de detalle y hasta cinco lecturas de detalle por ID. Sin continuaciones ni reintentos. |
| Respuesta | Hasta una cabecera y cinco líneas asociadas, con procedencia, cobertura y diagnósticos. Se conserva el cero frente a `null`, se señalan tipos inválidos y se mantiene separado Confirmado de Preventa. Una cabecera inicialmente ambigua impide leer detalle. Si la revalidación final falla, se suprimen las líneas observadas. |
| Protección | JWT validado por Supabase Auth, perfil con sesión de usuario, administrador activo en la lista explícita, CORS de origen exacto, `Cache-Control: no-store` y credenciales Microsoft en el backend. Graph solo recibe GET. Correcciones en memoria que se pierden al recargar. Sin escrituras ni almacenamiento comercial del lector. |

Las búsquedas de candidatos piden a Graph solo ID y `Title`. Un candidato con `Title` distinto queda excluido de las consultas comerciales. El lector revalida el ID y el `Title` de cada detalle al leerlo por ID. El proveedor puede devolver campos fuera de la proyección o una línea reasignada entre solicitudes. El lector bloquea el primer caso y excluye los cambios detectados en el segundo. La proyección desde el entorno autorizado y el riesgo residual de concurrencia siguen pendientes de revisión antes del despliegue. [Flujo y límites del lector](WAREHOUSE_T2_SHAREPOINT_QA_READ.md#vista-y-alcance-de-la-lectura)

Si falta un índice, el lector actual falla antes de leer la cabecera con `title_index_unverified` cuando Graph devuelve una definición que no lo acredita. La cabecera por ID es técnicamente viable como piloto separado de solo cabecera y requiere un cambio y una aprobación propios. Para entregar detalle, el propietario puede acreditar los índices necesarios o una clave de asociación indexada y documentada. Estas opciones requieren revisión aparte. No se propone un escaneo de listas ni relajar el filtro.

**Decisión al cierre.** GO de compatibilidad de esquema y NO-GO para despliegue comercial. Siguen pendientes la evidencia de proyección del proveedor, la revisión del riesgo concurrente por el dueño de los datos y Alexis, la autorización del ambiente, el origen HTTPS protegido, la identidad permitida, el ID del pedido, las credenciales y permisos existentes de lectura en las dos listas y las autorizaciones de configuración, despliegue y ejecución. Las pruebas 401/403 corresponden a la fase posterior a un despliegue autorizado. [Habilitación controlada](WAREHOUSE_T2_SHAREPOINT_QA_READ.md#habilitación-controlada-de-un-pedido)

## Acceso Supabase del candidato local

| Punto de partida del piloto | Estado y acción |
| --- | --- |
| Referencia técnica de Supabase | `tvwjtuotawpamkgtiote`. Registrada aquí como identificación documental. Confirmar clasificación QA, propietario, URL HTTPS autorizada y correspondencia con la función metadata-only v1 antes de compilar con valores reales. `Aveliza-SAAS-v2` en `supabase/config.toml` identifica la configuración local. |
| Verificación de una cuenta existente | El propietario consulta Auth Users en el proyecto aprobado, confirma que la identidad existente puede usar correo y contraseña y coteja su UUID con `public.profiles.id`, `is_active = true`, `role = administrator` y `WAREHOUSE_T2_QA_ALLOWED_USER_IDS` del lector candidato. La persona inicia sesión por sí misma en el origen aprobado. Registrar únicamente el resultado de las comprobaciones por canal privado. |
| Variables públicas | `VITE_SUPABASE_URL` con el origen HTTPS del proyecto aprobado y `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave `sb_publishable_` del mismo proyecto. Usar una configuración local ignorada o el entorno de compilación. El modo protegido es el predeterminado y funciona independientemente de `VITE_AUTH_MODE`. Las credenciales Microsoft se configuran únicamente en el backend previa autorización. |
| Endpoint comercial | `warehouse-t2-sharepoint-qa-read` existe localmente y está pendiente de autorización de despliegue. Cada solicitud verifica JWT contra Auth, UUID en allowlist y perfil administrador activo antes de contactar a Microsoft. Los rechazos y el presupuesto Graph se verificaron con transporte simulado. |
| Microsoft y SharePoint | Confirmar vigencia de credenciales de aplicación, tenant, sitio `AVELIZA_APPS` y acceso de lectura a `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`. Confirmar IDs efectivos de sitio, listas y columnas. |
| Índices y asociación | Ambos índices `Title` acreditados en metadatos. Cotejar los IDs de ambas columnas en la configuración. La igualdad literal y la comprobación acotada de unicidad siguen siendo obligatorias para traer detalle. |
| Revisión de Alexis | Validar clasificación y alcance de los datos y candidatos, proyecto y origen, controles de perfil y allowlist, visibilidad del propio perfil mediante RLS, límites, retención, registros y evidencia. Someter a revisión los cambios de estos controles, la configuración de acceso y cualquier propuesta de ampliar campos, listas, número de pedidos o retención. |
| Aprobación superior | El propietario de Supabase autoriza por separado la configuración y el despliegue. Nuevos permisos, consentimiento o ampliación de acceso Microsoft requieren a los directivos y al cliente según sus atribuciones. El dueño de los datos autoriza el pedido y los candidatos exactos. Roberto valida la definición funcional de los campos y la asociación. |

1. **Metadata-only.** Obtener autorización para consultar la función existente o recibir una exportación aprobada. Confirmar su versión y su contrato según «Comprobación de esquema con la función de metadatos» de esta ficha. Para la consulta, usar un único GET a `/functions/v1/warehouse-t2-sharepoint-metadata-qa` en el proyecto aprobado, sin cuerpo ni parámetros, con el JWT de usuario en `Authorization: Bearer …` y la clave pública del proyecto en `apikey` si la requiere el gateway. Guardar el resultado técnico por canal privado y acreditar índices, tipos y alcance de permisos antes de preparar una lectura.
2. **Primera lectura de un pedido.** Con aprobación expresa del despliegue, configurar el lector en el entorno autorizado con el origen HTTPS, el UUID permitido y un solo ID numérico de cabecera. Verificar 401 sin sesión o con JWT vencido y 403 con una identidad autenticada fuera de la allowlist. Con la autorización específica de lectura y el esquema acreditado, la persona autorizada inicia sesión, pulsa **Consultar pedidos autorizados** una vez y verifica la procedencia, la cobertura y los diagnósticos. El presupuesto es de hasta 11 GET a Graph, 20 candidatos de detalle y cinco lecturas comerciales de líneas. Registrar resultado técnico y conteos. Cerrar sesión al concluir.

**Privacidad del navegador.** El SDK mantiene el estado Auth y los tokens en memoria. El cliente QA desactiva la persistencia, la detección de sesión por URL y la renovación automática. La vista vence al expirar el JWT aceptado. React mantiene el snapshot y las correcciones en memoria. La recarga exige iniciar sesión nuevamente. El cierre, el cambio de sesión y los rechazos 401/403 limpian la vista y cancelan consultas pendientes. Cada nueva consulta vuelve a comprobar la autorización en el servidor y descarta el snapshot anterior antes de solicitar otro. Una revocación remota se refleja en la siguiente consulta o cuando venza el JWT aceptado. Las correcciones se descartan con la vista y carecen de una ruta de envío.

## Comprobador de metadatos desde PowerShell

El operador ejecuta [el comprobador local](../scripts/qa/sharepoint-metadata-check.mjs) en Windows Terminal con PowerShell, desde la raíz del worktree, con Node.js 24 y las dependencias del repositorio instaladas. La verificación externa identificó la función activa `warehouse-t2-sharepoint-metadata-qa`, versión 1, con `verify_jwt=true`. El comprobador se limita a ese endpoint y al proyecto `tvwjtuotawpamkgtiote`.

Con un archivo local autorizado `.env.sharepoint-live.local` que contenga solo `VITE_SUPABASE_URL=https://tvwjtuotawpamkgtiote.supabase.co` y `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave pública `sb_publishable_` del mismo proyecto, ejecutar:

```powershell
node --env-file=.env.sharepoint-live.local .\scripts\qa\sharepoint-metadata-check.mjs
```

Si la configuración pública ya está cargada en el entorno de esa consola, ejecutar directamente:

```powershell
node .\scripts\qa\sharepoint-metadata-check.mjs
```

El operador introduce el correo del administrador activo y, en el segundo aviso, teclea la contraseña oculta y pulsa Enter. Usar un terminal interactivo, sin redirección ni grabación de la sesión. Las credenciales se introducen en los avisos de Node, fuera de los comandos, de los archivos y del chat. El JWT se usa en memoria. El cierre se limita a la sesión abierta por el comprobador. `session_close: unconfirmed` indica que el SDK no pudo confirmar el cierre. El proceso termina y descarta la sesión en memoria.

- **Formato.** `http_status: 200`, `status: metadata_only` y `metadata_complete: true` identifican un inventario legible. Un `metadata_format_error` informa una `reason` concreta y, cuando aplica, la lista y la columna autorizada. El comprobador conserva literalmente el valor remoto de `contract_verified`, incluido `false`.
- **Índices y esquema.** El comprobador calcula `title_indexed` a partir de la columna cuyo nombre interno es exactamente `Title`. `title_index_state` distingue `indexed`, `not_indexed`, `index_unconfirmed` y `column_missing`. `schema_check: go` requiere ambos índices explícitamente en `true`, el sitio acreditado y los campos del lector con tipos compatibles. Un índice falso, una columna requerida ausente o un tipo incompatible producen `no_go`. Un índice sin confirmar, un tipo ausente o desconocido o una elección de cardinalidad pendiente pueden dejar el resultado en `indeterminate`. Revisar `schema_issues`, `missing` y `diagnostics`. La unicidad de `Title` y la autorización de la primera lectura se comprueban por separado.
- **Alcance.** El cliente hace un GET del perfil y, si está autorizado, un GET sin cuerpo ni parámetros a la función de metadatos. La evidencia del comportamiento de Graph es el código desplegado revisado, que limita las rutas a sitio, lista y columnas. `requests` informa los GET de Graph y el POST de token Microsoft ejecutados por el servidor, frente a `budget` de hasta 12 GET, un POST de token y 60 segundos. Los contadores por sí solos no acreditan las rutas.
- **401.** Revisar la fase mostrada y confirmar que el login y la sesión correspondan al proyecto. Detener esta ejecución.
- **403.** Verificar por el canal autorizado que la cuenta existente tiene perfil `administrator` con `is_active = true` y que el ambiente permite la operación. Detener esta ejecución.
- **504 o `timeout`.** Registrar la fase, el estado HTTP si se recibió y los contadores disponibles. Pedir al propietario que revise la duración y las categorías técnicas de la función. El comprobador no reintenta la consulta.

La prueba local con transporte simulado se ejecuta con `node --test scripts/qa/sharepoint-metadata-check.qa.mjs`.

### Conciliación del inventario real

El resultado comunicado por el operador fue HTTP 200 con `metadata_only`, inventario completo, `contract_verified: false`, cinco GET a Graph, un POST de token y ambos índices `Title` en `true`. El comprobador descartaba `Macho_confirmado` en el filtro de salida porque solo admitía `Macho_Confirmado`. También exigía esa grafía incorrecta al verificar los campos del lector, lo que produjo un faltante local aunque `missing` y `diagnostics` del detalle estuvieran vacíos.

| Familia | Nombres internos literales de `TBR_CLIENTES_DETALLE` | Tipo |
| --- | --- | --- |
| Confirmado | `cantidad`, `cantidadhembra`, `cantidadmacho` | `number` |
| Preventa | `Cantidad_confirmada`, `Hembra_Confirmado`, `Macho_confirmado` | `number` |

El handler de metadatos exige los seis nombres exactos y diagnostica tipos distintos de `number`. La revisión local concuerda con el inventario comunicado, la documentación del export de ListSchema 2026 y las DataCards de Power Apps. La fixture reproduce el resultado estructural y conserva las seis columnas. El adaptador mantiene las dos familias independientes y conserva ausencias como `null`. [Inventario de origen](WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md) · [DataCards de Power Apps](WAREHOUSE_T2_R3_SHAREPOINT_QUANTITY_DISCOVERY.md) · [Adaptador Graph](../src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts)

**Cardinalidad acreditada por el operador.** En la configuración de SharePoint de `AVELIZA_APPS`, lista `TBR_CLIENTES_DETALLE`, el operador comprobó que `Producto0` y `Ave` usan **Menú desplegable** y tienen desactivada la opción **Casillas (permitir varias selecciones)**. El comprobador registra esa evidencia en `choice_cardinality_evidence` al cotejar el sitio y el ID de la lista del inventario. La revisión aplica solo a esos dos nombres internos y únicamente cuando el inventario los tipa como `choice`. Otra lista, un ámbito indeterminado o un campo `choice` distinto requieren su propia evidencia. [Tipos de campo de SharePoint](https://learn.microsoft.com/en-us/sharepoint/dev/schema/field-element-field)

**GO de compatibilidad del esquema.** La constatación del operador resuelve ambas advertencias y el adaptador puede consumir cadenas en esos dos campos. Las columnas remotas se conservan como `choice` y `contract_verified: false` sigue siendo el valor del servicio. `schema_check: go` es la conclusión local para el inventario conciliado, con ambos índices y los seis nombres numéricos acreditados. El despliegue comercial sigue en **NO-GO** hasta acreditar la proyección y cerrar las condiciones operativas. [Plan de habilitación controlada](WAREHOUSE_T2_SHAREPOINT_QA_READ.md#habilitación-controlada-de-un-pedido)

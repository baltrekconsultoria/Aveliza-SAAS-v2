# Aveliza Fase 2 · Piloto QA de lectura SharePoint

La entrada `/qa-sharepoint/` tiene un build dedicado. El modo predeterminado compila el acceso Supabase y exige una acción explícita de consulta. `sharepoint-live` permite configurar el mismo acceso mediante un entorno de compilación dedicado. Las fixtures sintéticas requieren el modo explícito `sharepoint-fixtures`. [Preparación y dependencias del piloto R7](WAREHOUSE_T2_R7_SHAREPOINT_INTEGRATION_QA.md)

## Contrato de Pedidos de Venta

`AVELIZA_APPS` expone las listas `TBR_CLIENTES` para cabeceras y `TBR_CLIENTES_DETALLE` para líneas. Cada lista usa Graph `item.id` como identidad técnica. La asociación exige igualdad literal de `Title` y una cabecera única. Se conserva el ID de cada cabecera autorizada aunque su referencia esté duplicada. Las duplicidades, referencias vacías y asociaciones inciertas se presentan como diagnósticos. Compras T1 tiene un contrato independiente y sigue fuera de esta vista.

| Lista | Campos |
| --- | --- |
| Cabecera | `item.id`, `Title`, `cliente`, `Estado_venta` |
| Detalle | `item.id`, `Title`, `cliente`, `Producto0`, `Ave`, `Proveedor`, `unidades` y las seis cantidades |
| Confirmado | `cantidad`, `cantidadhembra`, `cantidadmacho` |
| Preventa | `Cantidad_confirmada`, `Hembra_Confirmado`, `Macho_confirmado` |

`Estado_venta = Confirmado` se reconoce literalmente como estado confirmado. La vista puede mostrar otros estados de los IDs autorizados para revisión. Las cantidades se leen de forma independiente, sin derivación ni sustitución, y `null` se distingue de `0`. Los campos legacy `producto` y `granja` carecen de sustitución automática. [Discovery de fuente](WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md), [DataCards](WAREHOUSE_T2_R3_SHAREPOINT_QUANTITY_DISCOVERY.md), [ADR 0008](adr/0008-warehouse-t2-sales-order-integration.md)

## Vista y alcance de la lectura

La vista muestra un snapshot inmutable y guarda los seis valores corregibles por ID técnico de detalle en un `Map` de React. Cancelar descarta el borrador. Restaurar elimina la corrección del ID. El cambio entre Pedidos y Diagnósticos conserva ambas cosas. Recargar, cerrar sesión o dejar vencer la sesión elimina las correcciones. Una celda vacía del editor equivale a `null`. El editor admite números finitos, con punto o coma decimal, y conserva la unidad de origen. La etiqueta **CORRECCIÓN SIMULADA · NO GUARDADA EN SHAREPOINT** acompaña cada línea corregida.

La función nueva `warehouse-t2-sharepoint-qa-read` verifica el JWT del usuario contra Supabase Auth y consulta su perfil con el propio JWT del usuario. Requiere rol `administrator` activo y UUID autorizado explícitamente en el backend. El handler aplica la verificación en cada GET y devuelve 401/403 antes de obtener un token Microsoft. El CORS acepta un único origen QA. Las respuestas, errores y preflight llevan `Cache-Control: no-store`. La entrada live solo usa la clave publicable de Supabase y la sesión queda en memoria. El acceso real depende también de publicar bajo un origen HTTPS controlado que sea distinto del standalone público.

La lectura empieza con hasta **3 IDs de cabecera preautorizados**. Se traen los pedidos por ID puntual y se comprueban ambos índices `Title` por sus IDs de columna antes de ejecutar una igualdad acotada. La comprobación de cabecera trae hasta 2 candidatos por pedido y solo lee `item.id` y `Title`. Si no puede demostrar unicidad, la vista indica «Sin asociación acreditada» y el endpoint se abstiene de traer el detalle. Los candidatos de detalle devueltos con un Title distinto se contabilizan como incidencias sin divulgar campos de pedidos fuera del piloto. Por su alcance, la consulta no descubre huérfanos globales. El detalle trae hasta 20 candidatos por pedido en una sola página. Si Graph anuncia una continuación, la vista indica lectura parcial. “Completa dentro del alcance” solo significa que se obtuvo el detalle de los IDs seleccionados dentro del piloto. La lectura de ambas listas consiste en solicitudes sucesivas a un origen mutable. [Graph List items](https://learn.microsoft.com/en-us/graph/api/listitem-list?view=graph-rest-1.0), [Graph columnDefinition](https://learn.microsoft.com/en-us/graph/api/resources/columndefinition?view=graph-rest-1.0)

La función usa hasta 11 GET de Graph por solicitud, incluidas dos consultas de metadatos; se solicitan hasta 69 ítems comerciales a Graph, de los que hasta 63 pueden salir con datos comerciales hacia la vista. El límite global es 18 segundos y cada llamada usa como máximo 8 segundos. Los valores de tipo inválido dentro de registros autorizados aparecen literalmente con un aviso. Las líneas con valores inválidos quedan en solo lectura. Un fallo estructural de Graph genera un error. Ante un fallo de Graph, el cliente muestra un error sin reutilizar datos de una lectura previa ni suplirlos con fixtures. El intercambio de credenciales usa POST exclusivamente contra el endpoint OAuth de Microsoft; las llamadas a Graph son GET y fallan ante redirecciones. El endpoint QA rechaza métodos de escritura. El snapshot y las correcciones viven en memoria, sin logs de aplicación con valores comerciales ni escrituras a SharePoint o a Supabase.

## Evidencia previa y condiciones para habilitar el piloto

El spike histórico tuvo éxito técnico el **7 de octubre de 2026** con una sesión de administrador. Su v5 procesó muestras de hasta 600 cabeceras y 600 detalles y devolvió métricas agregadas. La integración de noviembre prepara un contrato separado. La evidencia de octubre no acredita vigencia de credenciales, permisos mínimos, índices ni lectura actual con una identidad autorizada.

Para pedir autorización específica antes de una primera lectura real, completar este registro con los propietarios del entorno:

| Dato | Requerido para la primera lectura |
| --- | --- |
| Ambiente exacto | Origen HTTPS privado elegido para `/qa-sharepoint/` y proyecto Supabase QA exacto. Sitio `AVELIZA_APPS` identificado en el repositorio. Host, tenant y sitio efectivos por confirmar con sus propietarios. |
| Identidad | UUID de un administrador activo autorizado para la prueba y aplicación Microsoft aprobada con acceso mínimo de lectura a ambas listas. Vigencia y alcance actuales pendientes de confirmar. |
| Listas | `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`, con ID exacto de lista y de columna `Title` por ambiente. Confirmar que `Title` está indexado en ambas. |
| Tope inicial | 1 ID de cabecera acordado; hasta 2 candidatos de unicidad y 20 candidatos de detalle, sin seguir continuaciones. Hasta 21 ítems comerciales en la respuesta. |
| Campos | Los definidos en la tabla del contrato; la comprobación de unicidad solo lee ID y `Title`. |
| Protección | HTTPS, acceso privado al origen QA, lista explícita de usuarios, control de perfil activo, CORS exacto y `no-store`. Registrar solo resultado técnico y conteos de la prueba. |
| Persistencia | Memoria del servidor durante la solicitud y React durante la sesión. Sin copia comercial estática ni almacenamiento en Supabase. |

Una vez autorizado ese registro, solicitar autorización de despliegue y configuración del endpoint separado, probar el 401/403 sin lectura y efectuar un único GET positivo con la identidad aprobada. Durante la revisión local, el acceso protegido se prueba con Auth y Edge simulados. Las fixtures siguen disponibles como preview explícito.

Configuración privada de la función, con valores aprovisionados por el propietario:

- `WAREHOUSE_T2_QA_ALLOWED_ORIGIN`, origen HTTPS exacto del piloto, sin barra final.
- `WAREHOUSE_T2_QA_ALLOWED_USER_IDS`, UUIDs autorizados, separados por comas.
- `WAREHOUSE_T2_QA_HEADER_ITEM_IDS`, hasta tres IDs Graph numéricos, separados por comas.
- `WAREHOUSE_T2_QA_HEADER_LIST_ID`, `WAREHOUSE_T2_QA_DETAIL_LIST_ID`, `WAREHOUSE_T2_QA_HEADER_TITLE_COLUMN_ID`, `WAREHOUSE_T2_QA_DETAIL_TITLE_COLUMN_ID`.
- `WAREHOUSE_T2_QA_MS_TENANT_ID`, `WAREHOUSE_T2_QA_MS_CLIENT_ID`, `WAREHOUSE_T2_QA_MS_CLIENT_SECRET`, `WAREHOUSE_T2_QA_MS_SITE_ID`.
- `SUPABASE_URL` y `SUPABASE_ANON_KEY` provistos por el runtime. El navegador recibe solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para el modo live.

## Habilitación controlada de un pedido

### Preparación local

El esquema conciliado tiene **GO de compatibilidad**. El lector comercial sigue en **NO-GO para despliegue** hasta aprobar el alcance de candidatos y completar la configuración y las autorizaciones del piloto. [Evidencia del esquema](WAREHOUSE_T2_R7_SHAREPOINT_INTEGRATION_QA.md#conciliación-del-inventario-real)

| Control | Comportamiento del lector local |
| --- | --- |
| JWT, perfil y allowlist | Verifica el bearer contra `/auth/v1/user` de Supabase. Exige un usuario autenticado, UUID explícitamente permitido y perfil `administrator` activo consultado con el JWT del usuario. Los rechazos preceden a OAuth de Microsoft. CORS exige el origen exacto y todas las respuestas usan `no-store`. |
| Cabecera y detalle | Obtiene una cabecera por cada ID fijado en el backend. El código admite hasta tres IDs. Para el primer piloto se configura y coteja exactamente uno. La consulta de unicidad pide hasta dos candidatos de cabecera con ID y `Title`. El detalle se limita a una página de hasta 20 candidatos. Con un ID, el presupuesto es de cinco GET a Graph y un POST de OAuth a Microsoft. |
| Asociación | Exige ambos índices `Title` en runtime e igualdad literal y sensible a mayúsculas. Una cabecera ambigua, vacía o con unicidad indeterminada impide la lectura de detalle. Una continuación de detalle se marca parcial. Los IDs repetidos generan error, sin consolidación. |
| Datos, memoria y logs | Conserva `null` frente a `0` y mantiene las cantidades de Confirmado y Preventa separadas. Solo usa GET contra Graph. El código carece de rutas de escritura, persistencia y logs de valores de pedidos. React mantiene el snapshot y las correcciones en memoria. Revisar por separado la configuración de captura de cuerpos y cabeceras del hosting, proxies y observabilidad. |

**Límite de minimización.** La consulta de detalle pide los campos comerciales en la misma página que acredita el `Title` literal. Si Graph incluye candidatos de otros pedidos, el backend recibe sus campos antes de descartarlos. El navegador recibe el recuento de candidatos rechazados. El dueño de los datos y Alexis deben aprobar expresamente ese alcance dentro de los 20 candidatos. Si solo se autorizan campos comerciales de líneas ya acreditadas, el candidato actual queda bloqueado. La alternativa requiere una fase previa acotada con ID y `Title`, y una lectura comercial vinculada a esa evidencia. Su revisión debe contemplar cambios de `Title` entre solicitudes y un presupuesto nuevo. [Filtros y proyección de Graph](https://learn.microsoft.com/en-us/graph/api/listitem-list?view=graph-rest-1.0)

1. Registrar en la ficha privada el proyecto `tvwjtuotawpamkgtiote`, la aprobación del ambiente y el origen HTTPS privado de `/qa-sharepoint/`. Usar el origen exacto en formato `https://host[:puerto]`, sin ruta ni barra final. Verificar el acceso privado al hosting y que el entorno excluya cuerpos y credenciales de su observabilidad.
2. El propietario de Supabase coteja el UUID de la cuenta existente con `public.profiles.id`, `role = administrator` e `is_active = true`. Registrar solo ese UUID como valor de `WAREHOUSE_T2_QA_ALLOWED_USER_IDS` para el piloto. Confirmar que el usuario puede consultar su propio perfil con las políticas existentes.
3. Obtener del dueño de los datos el `item.id` de una sola cabecera autorizada en `TBR_CLIENTES`. Cotejar la lista y el formato `^[1-9][0-9]{0,9}$`. El ID único va en `WAREHOUSE_T2_QA_HEADER_ITEM_IDS`, sin coma ni parámetros de consulta. Registrar por separado la autorización del alcance de candidatos.
4. Cotejar IDs de sitio, listas y columnas `Title` con el inventario aprobado. El responsable de Microsoft confirma la vigencia y el alcance efectivo de la aplicación de lectura existente en ambas listas. El propietario comprueba la disponibilidad de todas las variables listadas arriba, incluidas `SUPABASE_URL` y `SUPABASE_ANON_KEY` del runtime. Los valores de backend se gestionan en Edge Functions Secrets del proyecto cuando se autorice la configuración. [Variables de Edge Functions](https://supabase.com/docs/guides/functions/secrets)
5. Compilar el frontend con las variables públicas `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del mismo proyecto, desde un entorno local autorizado. El artefacto sale en `dist-qa-sharepoint-live`. Su publicación pertenece a la fase remota.

```powershell
npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --mode sharepoint-live
```

### Operaciones remotas después de autorización

1. Obtener la aprobación del propietario para configurar y desplegar. Confirmar que el lector comercial conserva en `supabase/config.toml` la configuración `verify_jwt = false` del gateway. La validación de JWT, perfil y allowlist ocurre dentro del handler. Desde la raíz del worktree desplegar solo el lector revisado y verificar su versión en el Dashboard. La función de metadatos conserva su configuración. [Despliegue de Edge Functions](https://supabase.com/docs/guides/functions/deploy)

```powershell
& .\node_modules\.bin\supabase.cmd functions deploy warehouse-t2-sharepoint-qa-read --project-ref tvwjtuotawpamkgtiote
& .\node_modules\.bin\supabase.cmd functions list --project-ref tvwjtuotawpamkgtiote
```

2. Publicar el artefacto protegido en el origen autorizado. Verificar CORS y `no-store`. Comprobar un GET sin bearer desde el origen aprobado para obtener 401 y un GET con origen ajeno para obtener 403. Si se autoriza una identidad existente fuera de la allowlist, comprobar su 403 desde el origen aprobado. Estos rechazos preceden a Graph. Registrar el estado HTTP y el control verificado.
3. Con el pedido y los candidatos autorizados, la persona permitida inicia sesión en `/qa-sharepoint/` y pulsa **Consultar pedidos autorizados** una sola vez. Una sola ejecución es un control operativo del piloto. El endpoint aplica límites por solicitud. Revisar una cabecera como máximo y hasta 20 líneas, junto con procedencia, cobertura y **Diagnósticos**. Observar ambigüedades, continuaciones y tipos inválidos tal como se muestran. Las correcciones QA, si se prueban, quedan en memoria. Cerrar sesión al terminar. Registrar hora, versión, estado, cobertura y conteos, sin copiar datos del pedido ni credenciales. Ante 401/403, fallo del proveedor o resultado parcial, concluir esa ejecución con su diagnóstico.

## Desarrollo y pruebas

```text
npm exec -- vite --configLoader runner --config vite.sharepoint.config.ts
npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --mode sharepoint-fixtures
node --experimental-transform-types --test supabase/functions/warehouse-t2-sharepoint-qa-read/handler.qa.ts
deno check --config supabase/functions/warehouse-t2-sharepoint-qa-read/deno.json supabase/functions/warehouse-t2-sharepoint-qa-read/index.ts
```

Abrir `http://127.0.0.1:4175/qa-sharepoint/`. Sin la configuración pública se muestra el acceso restringido. Para repetir las pruebas de navegador tras compilar las fixtures, usar el modo `sharepoint-live` con `VITE_SUPABASE_URL=https://qa-auth.example.test`, `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic_only` y `VITE_AUTH_MODE=mock` para comprobar que la entrada protegida ignora el modo mock. Ejecutar `npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --mode sharepoint-live` y luego `node scripts/qa/sharepoint-browser.qa.mjs`. El script usa Chrome local (`QA_CHROME_PATH` permite indicar otro binario Chromium), intercepta Supabase Auth, perfiles y Edge, y bloquea orígenes externos inesperados. Las capturas se escriben en `evidence-qa-sharepoint/`.

Para comprobar también el acceso restringido, quitar ambas variables públicas del entorno y compilar con `npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --outDir dist-qa-sharepoint-restricted`. Ejecutar el script de navegador con `--restricted`.

Para el smoke integrado, compilar el funcional con `vite.qa.config.ts`, HW01 con `vite.hardware.config.ts` y la entrada protegida con los valores sintéticos anteriores. Iniciar el preview integrado e indicar su origen local en `QA_INTEGRATED_SMOKE_URL` antes de ejecutar el script. Se verifica el tablero sintético, HW01 offline con las capturas deshabilitadas y la entrada protegida del montaje SharePoint.

Las auditorías del funcional, de HW01 y de SharePoint examinan los módulos incluidos en cada build. Los filtros de rutas del funcional y de HW01 usan la ruta relativa al worktree para que el nombre del directorio no altere el resultado. El handler se prueba con Auth y Graph simulados. El navegador cubre contraseña incorrecta, perfil ausente/inactivo, rol insuficiente, respuestas 401/403/504 y 200, vencimiento local, cierre, cambio de identidad, descarte al recargar y ausencia de almacenamiento y de tráfico al editar, a 1920 × 1080 y 1600 × 900.

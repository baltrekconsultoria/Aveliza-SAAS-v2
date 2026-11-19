# Aveliza Fase 2 · Piloto QA de lectura SharePoint

Base integrada `1680a3d1defdf1d5c2124f34563af1579baf12f0` en la rama `feat/phase2-sharepoint-live-read-ephemeral-qa`. La entrada `/qa-sharepoint/` tiene un build dedicado. El modo normal usa las fixtures sintéticas existentes. El modo `sharepoint-live` compila la entrada con inicio de sesión Supabase y exige una acción explícita de consulta. La integración sobre R7 conserva las entradas y configuraciones del funcional y HW01.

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

Una vez autorizado ese registro, solicitar autorización de despliegue y configuración del endpoint separado, probar el 401/403 sin lectura y efectuar un único GET positivo con la identidad aprobada. Hasta entonces el candidato funcional es el preview de fixtures.

Configuración privada de la función, con valores aprovisionados por el propietario:

- `WAREHOUSE_T2_QA_ALLOWED_ORIGIN`, origen HTTPS exacto del piloto, sin barra final.
- `WAREHOUSE_T2_QA_ALLOWED_USER_IDS`, UUIDs autorizados, separados por comas.
- `WAREHOUSE_T2_QA_HEADER_ITEM_IDS`, hasta tres IDs Graph numéricos, separados por comas.
- `WAREHOUSE_T2_QA_HEADER_LIST_ID`, `WAREHOUSE_T2_QA_DETAIL_LIST_ID`, `WAREHOUSE_T2_QA_HEADER_TITLE_COLUMN_ID`, `WAREHOUSE_T2_QA_DETAIL_TITLE_COLUMN_ID`.
- `WAREHOUSE_T2_QA_MS_TENANT_ID`, `WAREHOUSE_T2_QA_MS_CLIENT_ID`, `WAREHOUSE_T2_QA_MS_CLIENT_SECRET`, `WAREHOUSE_T2_QA_MS_SITE_ID`.
- `SUPABASE_URL` y `SUPABASE_ANON_KEY` provistos por el runtime. El navegador recibe solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para el modo live.

## Desarrollo y pruebas

```text
npm exec -- vite --config vite.sharepoint.config.ts
npm exec -- vite build --config vite.sharepoint.config.ts
node --experimental-transform-types --test supabase/functions/warehouse-t2-sharepoint-qa-read/handler.qa.ts
deno check --config supabase/functions/warehouse-t2-sharepoint-qa-read/deno.json supabase/functions/warehouse-t2-sharepoint-qa-read/index.ts
```

Abrir `http://127.0.0.1:4175/qa-sharepoint/`. Para repetir las pruebas de navegador, compilar el modo `sharepoint-live` con `VITE_SUPABASE_URL=https://qa-auth.example.test` y una clave publicable sintética. Ejecutar `npm exec -- vite build --config vite.sharepoint.config.ts --mode sharepoint-live` y luego `node scripts/qa/sharepoint-browser.qa.mjs`. El script utiliza Chrome instalado localmente (`QA_CHROME_PATH` permite indicar otro binario Chromium) e intercepta Auth y el endpoint en el dominio reservado de prueba. Las capturas se escriben en `evidence-qa-sharepoint/`.

Las verificaciones locales del 19/11/2026 pasaron TypeScript, Deno, los siete casos del handler con Graph/Auth simulados, Chromium a 1920 × 1080 y 1600 × 900, el build principal, las auditorías de aislamiento R6.1 y HW01, la prueba montada de R6.1, el proveedor TCP simulado de HW01 y las pruebas existentes de vista, adapter, mapper y spike. Los filtros de aislamiento existentes evalúan la ruta absoluta de cada módulo. Para esas auditorías se usó un worktree con un nombre neutro.

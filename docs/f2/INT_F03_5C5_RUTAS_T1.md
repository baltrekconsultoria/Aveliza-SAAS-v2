# INT-F03.5C.5 — lectura T1 por ruta

## Resultado conectado anterior

El operador informa que INT-F03.5C.4B, con autenticación real y administrador activo, mostró una compra y una ruta; la comparación SQL independiente coincidió en una ruta, una línea, cantidades asignadas, unidad presente, tráiler ausente y estados programados. La revisión administrativa reportó tres RPC y cuatro auxiliares sin mutaciones identificadas en sus cuerpos. Network fue revisado favorablemente según el operador; el conteo exacto no fue adjuntado. Es evidencia de lectura puntual, no certificación de cobertura operacional, aislamiento completo de red, autorización para una entrega ni aprobación funcional. No se reproducen identificadores, respuestas ni datos comerciales.

En el preflight reportado, las 352 compras observadas tenían versión comercial sincronizada 0. Para el caso probado, versión comercial y fuente de ruta eran 1, versión de ruta 1 y ambos estados programados. El adaptador comparaba la fuente de ruta con la versión sincronizada, creando un diagnóstico adicional de contradicción pese a coincidir con la versión comercial actual. Ahora distingue sincronización pendiente, fuente comercial de ruta divergente respecto a la versión comercial actual, versión ausente y diferencia de versión/estado entre resumen y detalle. Todas conservan cobertura parcial; no cambia bloqueos de recepción ni datos. La semántica de sincronización y el valor 0 requieren confirmación de Data; no se infiere la causa de los datos observados.

## Candidata local

La entrada aislada existente conserva sus puertas, sin P07. El usuario elige fecha obligatoria y consulta una página de 20 rutas; máximo offset 180. Cada página requiere una acción. La lista usa un único `list_routes_operational` con fecha inicial y final iguales, límite y offset; no obtiene detalles automáticamente. Seleccionar una ruta de la página vigente solicita una compra y un detalle de ruta, como máximo dos RPC adicionales. Se validan identidad, resumen, detalle, versiones y sesión; se descarta respuesta tardía tras cambio de sesión o desmontaje. Una petición ya enviada no se cancela en el servidor. No hay reintentos automáticos ni fallback a datos sintéticos. Cada acción y cada pestaña reinician su presupuesto; Auth/perfil y preflight son adicionales.

La tabla y Proveedores/Módulos usan las filas de la ruta seleccionada. Proveedores conserva siete columnas: código, tipo de pedido, jaba, ave, densidad, placa y proveedor; los campos sin equivalencia acreditada aparecen desconocidos. Las tablas principales muestran códigos y placas, con IDs internos para correlación. La cobertura es parcial por alcance de ruta; no acredita todas las rutas de la compra, un viaje, subtotal, recepción o inventario. Módulos son referencias visuales, sin disponibilidad. Standalone conserva únicamente su fuente sintética.

## Propuesta para Data antes de entrega conectada

Las RPC existentes transportan datos financieros, geográficos, eventos y metadatos adicionales. Esconder campos en React no restringe su entrega. Data debe definir y aprobar un contrato de lectura dedicado, con proyección mínima de servidor para lista por fecha y detalle de una ruta seleccionada: códigos funcionales, IDs de correlación estrictamente necesarios, fecha, estados y versiones, proveedor, placas, líneas, producto y cantidades/densidad expresamente autorizadas. Excluir importes, coordenadas, eventos, observaciones y medios salvo justificación explícita. Definir paginación y límites también para líneas; validar filtros, cuotas y volúmenes en servidor. Revisar usuarios activos, roles y alcance por recurso/organización en cada función, grants y RLS/SECURITY DEFINER efectivos; probar denegación con perfiles sin acceso y revisar que no existan rutas alternativas que devuelvan el mismo exceso de datos. Acordar consistencia temporal y tratamiento de versiones con Data y funcional. Esta propuesta no modifica las funciones alojadas y las RPC actuales no cumplen por sí solas el objetivo de minimización.

## Revisión local siguiente

Desde el worktree indicado, con dependencias ya disponibles, ejecutar los QA sintéticos de `intF035RouteBrowser.qa.ts`, `intF035T1Read.qa.ts`, `P07T1ReadPanel.qa.tsx`, las regresiones pertinentes y los builds local y standalone. Inspeccionar la entrada aislada con transporte completamente interceptado y datos inventados: fecha, páginas, selección, errores, sesión y Network (incluidos Auth/preflight); no usar credenciales ni conectar servicios. Verificar visualmente las siete columnas y ausencia de IDs en tablas principales. No usar como procedimiento conectado el texto histórico anterior de búsqueda por compra.

Para preparar una publicación conectada protegida faltan contrato mínimo y autorización de servidor implementados y verificados por Data, decisión funcional sobre semántica/versiones y presentación, prueba de denegación y aislamiento de red de la candidata final, evidencia reproducible de conteos, revisión del hosting/configuración y autorización explícita de entorno y publicación. El ensayo real previo no concede estas autorizaciones. SP-12 permanece NO-GO.

## Verificación local de esta candidata

Con fixtures inventadas: QA del navegador de rutas y adaptador T1, panel montado, regresión pura INT-F03.5 y TypeScript sin errores. Las pruebas cubren fecha inválida, página y selección explícita, error, cancelación/concurrencia, cambio de clave de sesión, cero y desconocido, sincronización pendiente y divergencia. El build aislado T1 y el build standalone pasaron en carpetas nuevas; la auditoría del grafo standalone excluyó Supabase, repositorios, Graph y RPC. No se ha inspeccionado en navegador la red de extremo a extremo de esta versión ni su presentación visual: queda para la siguiente revisión local. Los builds se ejecutaron sin configuración conectada y no son artefactos de publicación.

## INT-F03.5C.5A — certificación offline de extremo a extremo

**Dictamen técnico:** recorrido sintético de lectura aprobado para revisión local; no equivale a aceptación funcional, autorización de servidor ni publicación conectada. Código de partida `35d7cd0cdf42e625b4534b9e91daf56a6ac9627b`; pruebas del 27/11/2026 sobre candidata local con las correcciones de este hito. Se compiló la entrada aislada con configuración inventada y directorio de entorno vacío; no se leyeron credenciales. Edge usó perfil temporal, proxy local de bloqueo, resolución DNS externa denegada y CDP para interceptar antes de navegar: solo loopback continuó; Auth, perfil y RPC recibieron respuestas inventadas. No se observaron peticiones de página fuera del conjunto interceptado, solicitudes de mutación ni excepciones. El perfil temporal se eliminó al cerrar. Esta evidencia no certifica la red o permisos de un entorno real.

| Acción o fase | Auth | Perfil | Lista | Compra | Detalle ruta | OPTIONS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inicio de sesión administrador | 2 | 2 | 0 | 0 | 0 | 4 |
| Introducir fecha | 0 | 0 | 0 | 0 | 0 | 0 |
| Consultar primera página | 0 | 0 | 1 | 0 | 0 | 1 |
| Siguiente página | 0 | 0 | 1 | 0 | 0 | 1 |
| Seleccionar ruta | 0 | 0 | 0 | 1 | 1 | 2 |
| Repetir selección con divergencia inventada | 0 | 0 | 0 | 1 | 1 | 2 |
| Proveedores / Módulos | 0 | 0 | 0 | 0 | 0 | 0 |
| Cambiar fecha y consultar fecha vacía | 0 | 0 | 1 | 0 | 0 | 1 |
| Denegación: nueva lista y compra denegada | 0 | 0 | 1 | 1 | 0 | 2 |
| Cambio de sesión: lista, compra en vuelo y logout | 1 | 0 | 1 | 1 | 0 | 3 |
| Inicio con perfil sin acceso | 2 | 2 | 0 | 0 | 0 | 4 |

Las cifras son solicitudes observadas en este recorrido, no límites generales ni una medición conectada. La fase de cambio de sesión dejó terminar la respuesta inventada ya enviada, pero no produjo detalle de ruta ni mostró el resultado anterior. Ni el listado ni la paginación consultaron detalles automáticamente. El 403 de compra retiró el contexto previo y no produjo fallback. El perfil no autorizado no montó el panel. La edición de fecha limpió la ruta y las tablas antes de consultar.

Se revisaron las siete columnas `Cód.`, `T. Pedido`, `Jaba`, `Ave`, `Densidad`, `Placa`, `Prov.` y el cambio a Módulos. Las tablas principales presentaron código funcional, proveedor, producto, placa y cantidades y densidad de la fixture, sin UUID. Las equivalencias no acreditadas permanecen como guion; el viaje y el subtotal aparecen no acreditados. La sincronización pendiente se observó sin contradicción de ruta; al cambiar la versión de origen inventada se mostró además la divergencia comercial. La prueba no acredita semántica de negocio para datos reales.

Se corrigieron dos defectos observados: los controles de ruta y paginación no eran visualmente reconocibles como acciones; y un evento duplicado de la misma sesión al recuperar foco podía limpiar la consulta. La invalidación sigue aplicándose cuando cambia el token o se cierra la sesión. Pasaron nuevamente TypeScript, el panel montado y el recorrido completo con transporte interceptado; se comprobó también la vista interactiva y su cierre normal. No se repitieron las pruebas unitarias de módulos ajenos a estas correcciones.

Capturas, solo datos inventados: [navegador de rutas](evidencia-int-f03-5c5a/01-rutas.png), [Compras programadas](evidencia-int-f03-5c5a/02-compras.png), [Proveedores/Módulos](evidencia-int-f03-5c5a/03-hmi.png).

### Procedimiento del operador, exclusivamente sintético

Requisitos: Windows, Node.js, dependencias ya instaladas en el worktree y Microsoft Edge en su ubicación estándar. Abrir PowerShell en `Aveliza-SAAS-v2-f2-integration-local` y ejecutar:

```powershell
node scripts/qa/int-f03-5c5a-browser.mjs --view
```

El script recompila en `dist/int-f03-5c5a-offline`, arranca un servidor exclusivo de loopback y abre Edge con perfil temporal y transporte interceptado. Inicia sesión y navega automáticamente con identidad inventada; no se introducen claves reales. Esperar el mensaje `Vista sintética lista`. La fecha inventada `01/01/2026` tiene dos páginas, `02/01/2026` no tiene rutas; explorar **Anterior**, **Siguiente**, una ruta, **Proveedores** y **Módulos**. El visor solo simula esos casos y no sustituye el servicio. Pulsar Enter en la consola o cerrar el navegador para terminar; se cierra el servidor y se elimina el perfil temporal. El script no sobrescribe las capturas en modo `--view`. No servir el bundle por separado: su aislamiento depende del interceptador activo. Para repetir el ensayo automatizado y regenerar las tres capturas, ejecutar el mismo comando sin `--view`.

NET-07 se conserva como publicación exclusivamente sintética previa. No se despliega esta candidata ni se modifica Supabase; SP-12 continúa **NO-GO**. Permanecen los bloqueos de contrato mínimo y autorización de servidor, validación funcional y autorización de publicación descritos arriba.

## INT-F03.5C.6 — candidata estática NET-08-QA

Candidata sintética local para revisión funcional, sin despliegue. Amplía el standalone de NET-07 con búsqueda por fecha, páginas de dos rutas inventadas y selección explícita en Compras y Balance. Ejemplo `15/01/2030`; otra fecha muestra lista vacía. La ruta seleccionada alimenta únicamente la presentación de Proveedores/Módulos HMI; cambiar fecha o página limpia el contexto. Las agrupaciones anteriores, multijaba, historial, hoja, tablero, balanzas, tickets y Mi reparto siguen en el standalone; no se asocia la ruta a capturas ni a inventario. Datos, placas y códigos son inventados; el viaje y subtotal de las nuevas rutas no están acreditados. Cero y desconocido permanecen diferenciados. Las equivalencias HMI sin soporte se muestran como guion.

La salida se construye con `vite.qa.config.ts` en una carpeta independiente: su auditoría de grafo excluye Supabase, Graph, RPC, repositorios y dependencias de transporte. La exploración textual del bundle no halló indicadores de credenciales o endpoints operativos; los literales de namespace W3C y errores React no son servicios de aplicación. Se probó desde servidor estático loopback con CSP `connect-src 'none'`, DNS externo bloqueado y proxy de bloqueo, sin interceptador: navegación, página, ruta, versiones, cambio de fecha, página vacía, limpieza HMI, siete columnas, agrupaciones previas, dos versiones multijaba, bloqueo de recepción, hoja, tablero, balanza, presencia de tickets y Mi reparto. No se observaron solicitudes externas. TypeScript, modelo de tickets, repesaje montado y cálculos de balanza pasaron. Dos suites montadas antiguas no arrancan directamente por módulo virtual Vite; otra suite multijaba antigua falló una expectativa de texto de una pantalla distinta; los escenarios pertinentes se ejercitaron en navegador sobre el bundle real, sin afirmar que esas suites pasaron.

El ZIP, carpeta independiente, manifiesto, hash, build-info y cabeceras son artefactos locales: no se publicó nada y NET-07 permanece intacto. `build-info.json` identifica el commit fuente del bundle y `SHA256SUMS.txt` cubre cada archivo salvo el propio manifiesto. Antes de publicación manual, verificar sumas y aplicar y comprobar `_headers` en el hosting; la presencia del archivo no acredita que un servidor aplique sus cabeceras. NET-08-QA es solo una demostración sintética; no acredita el contrato mínimo ni autorizaciones pendientes de Data. SP-12 NO-GO.

# Continuidad por frente

## 24/12/2026 (~17:32) — AVZ-PES-19: preparar listas sin confirmar (PUBLICADO, autorizado)

- **Rama / código:** `claude/avz-integrado-20261223` · `f97a817`; paquete `cierre2412-f97a817`. **En línea:** `dpl_FH2xoBHXsHFjvhdKCJ782xcsZL9M` (17:32; 7/7 archivos servidos idénticos al paquete; ingreso sin errores de consola). Para volver: `dpl_6g8g1i6vMDWaKC8SmfZakK4DwsZd` (`f3cdef6`). **Antes de publicar:** ningún guardado en los 60 minutos anteriores. Solo web: sin SQL, permisos ni Edge Functions.
- **Diagnóstico:** la confirmación sí bloqueaba la preparación. En Pesadas los clientes de un camión sin confirmar no se podían pulsar y solo lo confirmado entraba en una lista. En el 02/12 las dos cuentas con acceso tienen permiso vigente (hasta el 25/12 16:00 y el 26/12 16:44): los permisos no explican el fallo. Lectura en la base, sin escribir.
- **Cambio:** tocar un cliente de un camión sin confirmar (en Destino o en «Clientes») lo pone en una lista marcada «SIN CONFIRMAR». No desplaza listas de pedidos confirmados. Quedan bloqueados captura, «Agregar», grabar registro, origen T1, exceso, «Lista» y pedido adicional. No cambia ninguna regla del servidor.
- **Límite:** las listas son una preferencia de pantalla guardada en ese navegador; no viajan con «Guardar evaluación» ni se ven en otra pantalla. Por eso prepararlas no modifica registros, tampoco en jornadas pasadas.
- **Pruebas locales:** `tsc`, 18 pruebas de pantalla (nueva `avzPes19`: un camión confirmado y dos sin confirmar) y navegador a 1600×900 con tres sin confirmar en una fecha pasada. **Sin ver en línea con sesión ni sobre el 02/12 real.**

## 24/12/2026 (~15:45) — AVZ-PES-18: camiones en Destino (PUBLICADO, autorizado)

- **Rama / código:** `claude/avz-integrado-20261223` · `37c9551`; paquete `cierre2412-f3cdef6` (mismo código). **En línea:** `dpl_6g8g1i6vMDWaKC8SmfZakK4DwsZd` (15:42; archivos servidos idénticos al paquete; ingreso sin errores de consola). Para volver: `dpl_3DXcFtZQVnq4p9RD9so4PAGL74wj` (`63c19eb`). **Antes de publicar:** ningún guardado en los 60 minutos anteriores. Solo web: sin SQL, permisos ni Edge Functions.
- **Diagnóstico** (lectura en la base): en el 03/12 los tres camiones «Ficticio» tienen asignaciones, sin vehículo ni confirmación. Pesadas solo listaba los confirmados y guardados, como exige también el servidor (`EVAL_CAPTURE_NOT_CONFIRMED`). No hay pérdida de datos.
- **Límite de datos:** cada camión necesita un vehículo distinto (`EVAL_VEHICLE_DUPLICATE`) y el maestro tiene uno: hoy solo se puede confirmar uno de los tres.
- **Cambio:** Destino lista todos los planificados, en orden de salida; los no confirmados dicen «SIN CONFIRMAR», con clientes, motivo e «Ir a confirmar». No reciben pesadas. El aviso superior queda para la jornada sin planificación.
- **Pruebas locales:** `tsc`, 17 pruebas de pantalla (nueva `avzPes18`) y recorrido en navegador (`DES_DEMO_TRUCKS=unconfirmed`, 1600×900 y 1920×1080): sin confirmar → vincular y confirmar → Pesadas. **Sin ver en línea con sesión.**
- **Observado en el 03/12:** Ficticio 1 tiene ahora 7 líneas (77 jabas) y solo una de 5; la [guía](DEMO_DESPACHO_20261228.md) contaba con 5, 5 y 8 para acreditar. Sin tocar.

## 24/12/2026 (~14:00) — AVZ-PES-14/15/17 (PUBLICADO, autorizado)

- **Rama / código:** `claude/avz-integrado-20261223` · `63c19eb`. **En línea:** `dpl_3DXcFtZQVnq4p9RD9so4PAGL74wj` (13:58; archivos servidos idénticos al paquete `cierre2412-63c19eb`). Para volver: `dpl_B83UqKLLaCLqQnWbsv4mtLhHSivA` (`f144a03`). **Sin SQL, permisos ni Edge Functions.**
- **Antes de publicar:** el último guardado en el servidor era de las 08:24 (consulta de solo lectura de fechas).
- **PES-14 (camiones T2):** lista permanente de camiones confirmados y, encima, detalle de clientes del elegido. Tocar un camión no mueve listas (solo vuelve al cliente ya atendido); tocar un cliente activa su lista.
- **PES-15 (precarga T1):** tocar la línea la vincula como origen (con la verificación de destino del servidor) y precarga. Sin pesadas, otra línea sustituye el origen; con pesadas no se cambia. Causas encontradas: hacía falta una segunda pulsación, el producto mostrado era siempre el del pedido, las rutas T1 no traen tipo de jaba (solo la recepción/cierre) y una jaba fuera de los 7 botones no se veía marcada. No se inventan jabas ni equivalencias.
- **PES-17 (exceso):** «Cancelar exceso», «Plegar», el exceso sin guardar no pasa a otro pedido ni camión, y en carga cerrada se explica sin ofrecer acciones. Las validaciones del servidor no cambiaron.
- **No se recibió** un AVZ-PES-16.
- **Pruebas locales:** `tsc` y 16 pruebas de pantalla (nuevas: `avzPes14`, `avzPes15`). En navegador con datos sintéticos (3 camiones × 2 clientes; `DES_DEMO_TRUCKS=1`): precarga, sustitución del origen, cancelación del exceso, pesada y guardado (revisión 5). Para guardar el origen en local se **simularon** el permiso de ruta y el destino Bambúes en `desStack/serve.mjs`.
- **En línea:** solo archivos servidos y carga de la pantalla de ingreso sin errores de consola. **Sin ver en línea:** precarga y guardado con origen, camiones y exceso. Sin prueba en pantalla táctil física.
- **Límites:** a 1920×1080 las listas de pesadas quedan 24 px más bajas; a 1600×900 las filas T1 pasan de 40 a 36 px; con el panel de exceso abierto hay que desplazarse.
- **Atención en el 03/12:** una pulsación en la tabla T1 asigna el origen y la disponibilidad sintética es para pesadas sin origen; ver [guía del 28/12](DEMO_DESPACHO_20261228.md).

## 24/12/2026 (cierre) — Validación final: versión estable, desarrollo detenido

- **Estado y dictamen:** [ESTADO_20261224.md](ESTADO_20261224.md). Publicado `f144a03` (`dpl_B83UqKLLaCLqQnWbsv4mtLhHSivA`); sin cambios de web, SQL ni permisos en la validación.
- **Pruebas añadidas** (`1c628a7`, solo `scripts/qa/avzEst040506.qa.mjs`): sin red, respuesta perdida, otra cuenta, otra jornada, acceso retirado y pedido no disponible. `desEvalStack` completo y `--des06` repetidos: correctos.
- **Comprobado en la base (solo lectura):** el 03/12 tiene 31 asignaciones en camiones «Ficticio», disponibilidad sintética para tres líneas de Ficticio 1 (18 jabas) y un único vehículo y chofer de prueba. Las recepciones reales no acreditan pesadas (el servidor exige `SYNTHETIC_QA`); se corrigió la guía anterior, que decía otra cosa.
- **Sin ejecutar:** recorrido integrado en línea. Existe disponibilidad FUN-06 sintética para el 24/12 con la cuenta de Juan, pero confirmar, cerrar y autorizar no se deshacen y requieren autorización expresa; no probaría la salida por el rol pesador (esa cuenta es supervisora).
- **Guía del 28/12** reescrita: [DEMO_DESPACHO_20261228.md](DEMO_DESPACHO_20261228.md).

## 24/12/2026 (tarde) — Estabilización: web PUBLICADA y SQL INSTALADO (autorizados)

- **Rama / código:** `claude/avz-integrado-20261223` · `f144a03`. **En línea:** `dpl_B83UqKLLaCLqQnWbsv4mtLhHSivA` (`f144a03`, ~13:05; archivos servidos idénticos al paquete). Para volver: `dpl_GahinWoQYbtST2QeimH5AT5xAEYA` (`3151cdc`, igual salvo un aviso) o `dpl_3TvFsVSRHufT5fM9nLiZTfZKYw7n` (`b43554d`, antes de la estabilización). La base solo cambió por el SQL de salida.
- **Decisión funcional:** Roberto Sheldon confirmó el 24/12/2026 que **el pesador autoriza la salida del camión** (AVZ-DES-06).
- **SQL instalado** (~12:58): `20261224180000_f2_eval_exit_by_duty.sql` (reversión: `.rollback.sql`). Historial, sesiones, cierres, acciones, autorizaciones y miembros del rol ejecutor idénticos antes y después. En transacción deshecha: Juan, Roberto y Alexis (cuenta administradora) pueden autorizar salidas hoy y el 28/12, no en el 20/12; una cuenta sin función no puede. **Ninguna salida real autorizada todavía.** Conexión administrativa: archivo de contraseña eliminado.
- **Jornadas (AVZ-EST-04):** la apertura se espera antes de consultar lo que depende de ella; distingue «abriendo», «sin autorización» y «error de conexión» (con «Reintentar»).
- **Pendientes (AVZ-EST-05):** ante un error se conserva la captura; una copia en el navegador (`sessionStorage`, por cuenta y jornada) permite «Recuperar pendiente» si nadie guardó encima. Con revocación efectiva se limpia la pantalla.
- **Cambiar jornada (AVZ-EST-06):** botón propio; pide guardar o descartar; no exige cerrar sesión.
- **Sesión al recargar (AVZ-EST-07):** es configuración deliberada, no defecto: `vite.f2-live.config.ts` hereda `VITE_T1_EPHEMERAL_SESSION='true'` (`persistSession:false`), anotado en `docs/f2/INT_F03_7_NET09_RO.md`. No se cambió. Si se decide conservarla, la opción acotada es guardarla por pestaña (`sessionStorage`) con el mecanismo estándar de Supabase Auth.
- **Carga (AVZ-REND-01):** medido en los registros del 24/12: ~3,3 s por pedido (mediana). Tras cuatro rechazos 503 simultáneos el navegador quedaba en 2 lecturas paralelas el resto de la carga (de ~13 a ~3 pedidos cada 5 s). Corregido: una ráfaga reduce una sola vez y el ritmo se recupera. En simulación, 400 pedidos: 687 s → 225 s. **Medido después en la web:** 208 pedidos en 110 s y 309 en 148 s, con tres 503 en cada carga y ritmo recuperado (por la mañana, 218 en ~3 min y 300 en ~5 min, en otras jornadas).
- **Táctil (AVZ-UX-02):** la estación entra completa a 1600×900 y 1920×1080; motivos, devoluciones y anulaciones usan teclado en pantalla. Chofer revisado a 375×812.
- **Pruebas locales:** `tsc`; 18 pruebas de pantalla y transporte; `desEvalStack` completo y `--des06`; recorrido en navegador con datos sintéticos. **En línea** (sesión de Juan, ~13:00, sin guardar; historial y huella idénticos): la jornada nueva 27/12 abrió sin ningún 4xx; «Cambiar jornada» de 23/12 a 27/12 sin cerrar sesión; Pesadas sin errores.
- **Visto en línea:** en el 01/12 (sin asignación para esa cuenta) la lectura se rechaza y el aviso decía «no guardó nada… vuelva a guardar». Corregido y **publicado** (autorizado) en `f144a03`; el texto nuevo se probó en local, no en línea.
- **Sin ver en línea:** recuperar un pendiente tras un error, salida por el pesador y Pesadas con camión confirmado (sin camiones, el aviso «falta camión confirmado» deja la estación ~35 px bajo el borde).

## 24/12/2026 — Recorrido en línea y corrección (PUBLICADA, autorizada)

- **Última revisión en la versión vigente** (jornada de Juan 23/12, sin guardar; base sin cambios, 11:57 Lima): listas completas en pantalla a 1600×900; precarga al vincular un origen (ave y aves/jaba fijadas, envase libre porque no se informa); aviso de sexo incompatible; «Selección libre»; teclado en pantalla; vista de lista; pedido adicional informa que no hay camiones abiertos (carga cerrada). El origen de prueba se quitó. **Sin ver en línea:** el aviso comercial con datos (solo aparece en otra fecha); la repetición se comprobó con prueba automática.

- **Recorrido con la sesión de Juan** en `dpl_F9muaRP9LQZaQxzR4yb1rbS3hXiD`, sin guardar (historial y huella de sesiones iguales antes y después; 11:31 → 11:42 Lima). Verificado: recuperar una jornada propia, estación de Pesadas, origen T1 con 7 líneas, camión confirmado con clientes, orden de carga, chofer del cierre y botón de pedido adicional. **No verificado en línea:** precarga al vincular un origen, teclado en pantalla y lista nueva (la recarga cierra la sesión).
- **Fallo encontrado:** el aviso de comparación comercial se duplica al cambiar de vista (claves de React repetidas); empuja las listas bajo el borde.
- **Corrección:** claves distintas y, en Pesadas, guardado, carga de pedidos y comparación comercial en una sola fila. Prueba `f2WorkspaceKeys.qa.mjs`; lint y pruebas de pantalla en verde. Medido en local a 1600×900 y 1366×768. Sin SQL.
- **Web vigente:** `dpl_3TvFsVSRHufT5fM9nLiZTfZKYw7n` (código `b43554d`, ~11:50; archivos servidos idénticos al paquete). Recuperación: `dpl_F9muaRP9LQZaQxzR4yb1rbS3hXiD` (mismo despacho, con el aviso duplicado) o `dpl_2icMvNRMFhQnr6GR2D5ecvuPCKth` (`fba8403`).

## 24/12/2026 — Cierre antes de vacaciones: despacho (PUBLICADO, autorizado)

**Empezar por [ESTADO_20261224.md](ESTADO_20261224.md)**, con instalación, permisos, balanzas y guía del 28/12.

- **Rama / código:** `claude/avz-integrado-20261223` · `08b07e3`.
- **Web en línea:** `dpl_F9muaRP9LQZaQxzR4yb1rbS3hXiD` (11:30 aprox.; archivos servidos idénticos al paquete). Anterior, para recuperar: `fba8403`, `dpl_2icMvNRMFhQnr6GR2D5ecvuPCKth`.
- **Permiso:** Alexis, función T2 Pesador sin vencimiento. Sin autorización de salida.
- **Cambios:** precarga desde el origen T1 con «Selección libre» y aviso de discrepancias; origen T1 y camiones T2 a la vez; listas en posiciones fijas; «Carga Nº»; pedido adicional y chofer desde el camión; teclados en pantalla; estación compactada. Sin SQL ni Edge Functions.
- **Pruebas locales:** `tsc` y 7 pruebas de pantalla correctas; recorrido en navegador con datos sintéticos (guardar, recargar y recuperar). **En línea solo se comprobó el ingreso y los archivos servidos; sin recorrido con sesión.**
- **Siguiente:** recorrer la guía del 28/12 con la sesión de Roberto o de Alexis.

## 24/12/2026 — AVZ-CIERRE-06: continuidad INSTALADA y verificada

**Instalación** (10:45 aprox., desde `aae59cd`, autorizada tras la reunión; sin actividad desde las 08:24): `cierre06.install.psql` completo, sin errores. Sin publicación web. Conexión administrativa cerrada y archivo de contraseña eliminado.

**Comprobado en la base:** funciones T2 de supervisor y pesador sin vencimiento; 7 guardas activas; salida 02/12, 03/12 y 24/12 y QA 03/12 (3 recibos, 12 compatibilidades) hasta el 24/03/2027; salida 23/12 sin revivir; membresías del rol ejecutor sin cambios; `anon` sin ejecución. Sesiones, historial, recibos, cierres, acciones y demás registros idénticos a la foto previa.

**Revocación e histórico** (transacción deshecha): sin función vigente no se escribe (02, 03 y 23/12: `EVAL_DUTY_REVOKED`); Roberto en 02/12 recibe `EVAL_DAY_READ_ONLY`; Juan pasa la guarda por su salida. La apertura no puede simularse desde la conexión administrativa (exige sesión de la aplicación).

**En la aplicación, cuenta de Juan:** jornada 26/12 abierta sola (supervisor, hasta 28/12, sin guardar nada); 01/12, vencida el 23/12, renovada al seleccionarla y con pedidos cargando; 03/12 con pedidos y 5 rutas T1 de Bambúes. La fecha se cambió por script porque el campo estaba bloqueado. **Sin verificar:** sesión de Roberto.

**Para el siguiente cierre funcional (observado, sin corregir):**
- Una jornada nueva solo se abre entre hoy y hoy+7.
- Con una jornada cargada, la fecha queda bloqueada («Jornada bloqueada mientras haya historial…»); para cambiar de día hay que recargar e ingresar otra vez.
- En la primera apertura, `ticket_modules`, `load_adjustments` y `commercial_changes` respondieron 403: salieron a la vez que `ensure_day` (misma carrera que se corrigió para T1 en `fba8403`, causa probable).
- Jornadas nuevas sin disponibilidad acreditada: permiten consultar y planificar, no acreditar pesadas ni tickets.

**Efectos vigentes:** 02/12 solo consulta para Roberto; mensaje genérico al intentar escribir en una jornada de solo consulta; nadie tiene salida en jornadas nuevas; `supervisor_scope` no se prolonga; un pedido adicional con disponibilidad sintética deja la jornada como de evaluación.

**Reversión:** `20261224170000…rollback.sql`; salida y QA, según la nota de cada archivo. **Fuera:** secreto de Microsoft Entra para SharePoint (TI debe revisar su vencimiento).

## 24/12/2026 10:10 — AVZ-CIERRE-05: instalado y publicado (autorizado)

- **SQL instalado:** `20261224100000_f2_eval_t1_site_day_reads` (psql como postgres). Concedió 32 lecturas: Juan 02/12 (4), 03/12 (5), 23/12 (6), 24/12 (8); Roberto 02/12 (4), 03/12 (5). Solo Bambúes; cada una vence con su jornada; `execute` solo para `authenticated`. Sesiones, 78 registros de historial y vigencias de jornada: sin cambios.
- **Web en línea:** `fba8403`, `dpl_2icMvNRMFhQnr6GR2D5ecvuPCKth`. Antes se publicó el aprobado `cfa1155` (`dpl_6YpTiMB29kpKDH6YkQfy2TsNcZtM`) y después la corrección del orden: abrir la jornada antes de pedir sus rutas.
- **Alcance de la concesión:** permite leer rutas y compras y elegirlas como origen de una pesada. No acredita recepción, stock ni disponibilidad.
- **Recuperación:** la web puede volver a `dpl_13kz4DKCc3SMmqHX5u3Vz4DTnWvR` sin tocar la base (ese paquete no llama a la función nueva y lee con las concesiones vigentes). La reversión SQL (cabecera del archivo) no borra filas; antes de aplicarla, comprobar si hay pesadas con origen vinculado.
- **Conexión administrativa:** archivo de contraseña eliminado.

### Verificación con sesión autenticada (24/12, cuenta de Juan, jornada 03/12)

- Tráilers programados: 5 rutas de Bambúes con sus compras. `ensure_day`, `sync_t1_reads` y las lecturas T1 respondieron 200.
- Pesadas: pantalla completa a 1366×768 (teclado, captura, producto, camión, LISTA y «Agregar a lista» visibles), abastecimiento T1 disponible, 28 incidencias plegadas y filtrables, «Salir de Pesadas» correcto.
- La selección de vehículo aparece en el camión ficticio; no se eligió ninguno. Vinculación probada solo en la demostración local sintética.
- Sin cambios: 31 asignaciones del 03/12, sesiones, historial, vigencias; último guardado 08:24.
- **No verificado:** sesión de Roberto; apertura de una jornada futura en producción (no hay rutas del 25 al 31/12; cubierto por `f2T1SiteDayReads` local).
- **Pendiente para confirmar camiones:** el maestro de Bambúes solo tiene un vehículo, de QA y de 100 jabas. Ficticio 3 lleva 114. Registrar los vehículos reales en «Maestros T2».

## 24/12/2026 — Cierre funcional: compras T1, modo Pesadas y camiones (preparado, sin instalar ni publicar)

Rama `claude/avz-integrado-20261223`. Publicado sigue siendo `f6b3668` (`dpl_13kz4DKCc3SMmqHX5u3Vz4DTnWvR`).

**Causa de «no cargan las compras» (acreditada por lectura):** todas las concesiones individuales de ruta (`net09_t1_private.route_grants`) vencieron el 23/12 a las 23:59. Con `net09_viewer`, `t1_ro_routes_by_date_v1` responde 200 vacío; con `administrator` sin concesión vigente, todas las lecturas T1 responden `NET09_DENIED`; `t1_ro_purchase_items_by_date_candidate` responde 403. Los datos existen: 03/12 tiene 7 rutas (5 a Bambúes, 3 compras). FUN-03 abrió la planificación comercial, no las concesiones T1.

**Corrección:**
- `supabase/candidates/20261224100000_f2_eval_t1_site_day_reads.sql` (no instalado): `f2_eval_sync_t1_reads(fecha)` concede a la propia persona, con función T2 y jornada autorizada, las rutas de esa fecha con destino a su sede, hasta el vencimiento de esa autorización. No revive revocadas. Al instalar concede lo de las jornadas ya vigentes. Reversión en la cabecera.
- La pantalla llama esa función antes de consultar rutas y compras; sin la función se comporta como antes.

**Pesadas:** pantalla completa con «Salir de Pesadas» (pide confirmación solo si hay un peso capturado sin agregar); incidencias de disponibilidad en una línea desplegable y filtrable, con aviso propio en la línea seleccionada; líneas T1 y cambios comerciales cerrados. Comprobado en demostración local sintética a 1366×768 y 1366×650.

**Camiones:** la sesión 03/12 de Roberto tiene 31 asignaciones en Ficticio 1–3, sin vehículo y sin confirmaciones. Ahora se vincula un vehículo del maestro al camión existente, sin rehacer la carga. **Límite de datos:** el maestro T2 de Bambúes tiene 1 vehículo disponible; para confirmar tres camiones faltan dos (se registran en «Maestros T2», rol administrator).

**Permisos de Roberto (solo lectura):** pesador hasta el 31/12; jornadas vigentes 02 y 03/12 hasta el 25/12 16:00 (la 24/12 se abre al elegirla); salida solo en 03/12. Sin sesión iniciada desde el 22/12 17:21.

**Pruebas:** `tsc`; `f2T1SiteDayReads` (PostgreSQL temporal local); 14 pruebas de pantalla afectadas, todas correctas. `f2LiveWeighingLists` ya fallaba en la base.

**Siguiente:** autorización única para instalar el SQL y publicar el paquete web.

## 23/12/2026 — AVZ-FUN-03 y FUN-06: instalado, publicado y verificado en consulta

- **Autorización:** el responsable autorizó la instalación agrupada («Autorizo todo») y registrar las dos funciones de pesaje.
- **SQL instalado:** `141000`, `150000`, `160000`, `170000`. Sesiones guardadas y membresías sin cambios; sin acceso anónimo. Contraseña local eliminada.
- **Funciones desplegadas:** `p07-verified-order-read`, `f2-order-limits`, `f2-delivery-zones-read` y `f2-customer-search` (nueva); las cuatro responden.
- **Funciones de pesaje:** `juan.mendez+net09` supervisor y Roberto pesador, hasta el 31/12.
- **Publicado:** paquete `fun0306-66ca09b/integrado`, despliegue `dpl_CkpE4hNFEQsmkmKVggoDo2nqHgFW`. Anterior: `dpl_Fs34YCXUhFg91msi4q7remJs1tTX`.
- **Verificado con sesión real (solo consulta), 23/12:** jornada 23/12 abierta desde la web; 305 pedidos autorizados, 295 verificados, 10 sin líneas, 0 errores; zonas de despacho agrupan. Búsqueda de clientes responde (200, 12 resultados). Sin disponibilidad, «Guardar pesada» queda deshabilitado. No se guardaron asignaciones ni pesadas.
- **Disponibilidad FUN-06 (autorizada):** jornada 24/12, sede Bambúes, producto `VIVO`, recepción `QA-DEMO-E3` (155 libres), categoría `QA-CAT`. No incluye `VIVO PELADO`. `QA-DEMO-E4` intacta. La web devuelve y ofrece `VIVO`; aún sin camiones confirmados ni pesada de prueba.
- **Prueba alojada de FUN-06 (autorizada), 23/12:** disponibilidad habilitada también para el 23/12; 1 jaba de un pedido del día asignada a `QA-T2-E3`; camión confirmado; pesada adicional de 1 jaba guardada, acreditada y reservada (E3 155 físico / 1 reservado; E4 intacta).
- **Cierre probado en la web (autorizado), 23/12:** lista `TKT-20261223-01` cerrada, ticket de servidor `bambues-M2-3` (módulo M2), carga de `QA-T2-E3` cerrada con hoja provisional (revisión 10); la línea comercial de 1 jaba quedó como no entregada con motivo. Pendiente de confirmación del supervisor: **salida no autorizada ni probada**.
- **Salida, 23/12:** intentada con la cuenta de evaluación y rechazada por el servidor (`DES_EXIT_DENIED`); sin cambios (revisión 10, 0 salidas). `des_exit_scope` solo cubre el 02/12 (evaluación) y el 03/12 (Roberto): **en el 23/12 y el 24/12 nadie puede autorizar salidas**. Registrarlo requiere autorización y la elevación temporal de rol (postgres no puede insertar en esa tabla).
- **Salida resuelta, 23/12 (autorizado):** habilitación de salida registrada para la cuenta de evaluación en el 23/12 y el 24/12, vigente hasta el fin de cada día, con `scripts/ops/f2DesExitScope.sql` (elevación temporal devuelta; membresías iguales). Salida de `QA-T2-E3` autorizada en el 23/12 (revisión 11). **Recorrido FUN-06 completo probado en la web:** pesada, lista, ticket, cierre y salida.
- **Carga de pedidos:** la verificación ya iba de 6 en 6; subida a 10 (`44eac4c`), 12 pruebas y `tsc` correctos, publicada como `dpl_7rMo2vXpHTHEne1DXGAzE1VV7EMx` (paquete `fun0306-44eac4c/integrado`; anterior `dpl_CkpE4hNFEQsmkmKVggoDo2nqHgFW`). Línea base con 6, jornada 24/12: 73 pedidos en 49 s. **Medido con 10:** los mismos 73 pedidos en 33 s (mediana 3,5 s por pedido, 73 respuestas 200, un 409 igual que antes, sin rechazos por límite). Con 305 pedidos se midieron después cerca de 4 minutos (la estimación de 2 fue errónea).
- **Corregido y publicado (23/12 ~17:36, `f6b3668`): vencimiento a los 10 min de la verificación de pedidos.** `src/f2Live/orderProofs.ts` relee (alcance de sede) los pedidos con verificación de más de 7 min antes de consultar, guardar o actuar, y cada minuto los referidos por la sesión guardada; la consulta de la sesión espera a que terminen de cargar los pedidos (antes un segundo operador podía ser rechazado al entrar). Sin cambios de base ni funciones. Pruebas: `f2OrderProofs`, `f2OrderProofsMounted`, 17 relacionadas y `tsc`. Publicado `dpl_13kz4DKCc3SMmqHX5u3Vz4DTnWvR` (paquete `fun0306-f6b3668/integrado`; anterior `dpl_7rMo2vXpHTHEne1DXGAzE1VV7EMx`). **Comprobado en la web (solo lectura), jornada 23/12:** la sesión se consultó una sola vez, tras terminar los 305 pedidos (295 verificados), sin rechazo (revisión 11); a las 17:46 la web releyó sola el pedido referido y la verificación pasó de vencer 17:48 a 17:56. No probado en la web: guardar después de 10 minutos (cubierto en local y en la prueba montada). En una jornada grande, «Consultar» pasados 7 min relee todos los pedidos cargados y puede tardar un par de minutos. Sin cubrir: el historial de inventario de jornadas pasadas sigue consultando sin releer pedidos.
- **Roberto en la jornada 24/12 (solo lectura, sin probar con su cuenta):** activo, sede Bambúes, habilitación de pesador; al elegir la jornada se une a la sesión compartida como operador (planificar, pesar, confirmar, ticket y cierre). No puede autorizar salidas el 24/12 (solo tiene permiso para el 03/12) ni anular una pesada ya incluida en una lista cerrada.
- **Orden para emitir el ticket:** cerrar la lista, «Guardar evaluación» y recién entonces emitir; el cierre de carga exige chofer y motivo de cada línea pendiente.
- **Para repetir en el 24/12:** los camiones «Ficticio» no se pueden confirmar; agregar `QA-T2-E3` desde «Otra referencia de camión», asignarle al menos una línea y confirmar. En el simulador solo `BAL-01` permite capturar (BAL-02 inestable, BAL-03 apagada).
- **Equipo de trabajo:** el DNS local falló dos veces durante la verificación («Failed to fetch» en la web); con un DNS público los nombres sí resolvían.
- **Observado:** 64 pedidos sin zona quedan fuera de la sede (regla: no inferir sede); completar la carga de 305 pedidos tarda unos 4 minutos porque cada pedido se verifica por separado.
- **Reporte de cierre del día:** `docs/REPORTE_ESTADO_20261223.md`.

## 23/12/2026 — AVZ-FUN-03 y FUN-06: candidato integrado (sin instalar ni publicar)

- **Rama:** `claude/avz-integrado-20261223`; código `66ca09b`, etiqueta `avz-fun-03-06-candidato`. Incluye los checkpoints de Codex (hasta `8a81846`) y la interfaz FUN-06A. Desde hoy la continuidad la lleva Claude.
- **FUN-03, completo en local:** caída automática por sede, apertura de jornada, cambios comerciales y recuperación histórica.
- **FUN-06, completo en local:** pedido adicional guardado en servidor, con acreditación y reserva, anulación, ticket, cierre, salida y ruta. Recorrido en pantalla hasta el ticket y recuperación tras recargar.
- **Paquetes:** `F2-LIVE-VERCEL/fun0306-66ca09b` (`integrado` y `fun03`, SQL, reversiones y guía). El arranque del paquete compilado no se pudo comprobar en local (el publicado se comporta igual al servirlo así); se comprueba al publicar.
- **Pruebas:** `--fun03-scope`, `--fun06`, `--fun04d` con FUN-03, pruebas focalizadas y `tsc` PASS. Batería sin base: ninguna falla nueva respecto de `0ed0b9d`.
- **Instalación:** `docs/AVZ_FUN_03_06_INSTALL.md`. Pendiente de una autorización agrupada: cuatro SQL, cuatro funciones, funciones de pesaje de las cuentas que se indiquen y publicación.
- **Pendiente del responsable:** qué cuentas reciben función de pesaje y con qué nivel (hoy no hay ninguna vigente).
- **Después:** habilitar FUN-06 en la evaluación requiere una recepción sintética propia para una jornada (no usar la del 03/12).
- **No tocado:** publicación vigente FUN-04D (`dpl_Fs34YCXUhFg91msi4q7remJs1tTX`), base y funciones remotas, SharePoint, T1, jornada 03/12.
- **Siguiente acción:** con la autorización, conectar (`entrega04/conectar.ps1`), instalar en el orden de la guía, verificar y publicar.

## 23/12/2026 — AVZ-FUN-06A: interfaz de pedido adicional (preparada, sin publicar)

- **Rama:** `claude/avz-fun-06a-20261223`, sobre `c499083`. Detalle: `docs/AVZ_FUN_06A_PEDIDO_ADICIONAL.md`.
- **Hecho:** botón y panel en Pesadas tras `VITE_F2_ADDITIONAL_ORDER`; borrador en pantalla con cliente, camión confirmado y abierto, pesadas y cantidades. Sin persistencia, SQL, RPC ni identificadores nuevos.
- **Pruebas:** `avzFun06a`, `avzFun04d` y `tsc` PASS; recorrido local (dos pesadas, resumen, quitar, descartar; listas comerciales sin cambios). Compilación con las opciones de publicación: el panel no se incluye; queda el texto del botón, que no se dibuja.
- **No tocado:** publicación vigente (FUN-04D), SQL remoto y jornada 03/12.
- **Pendiente del contrato (Codex):** registro, maestro de clientes completo, disponibilidad, ticket, vínculo con la carga y recuperación. Puntos de la caída automática anotados en el documento.

## 23/12/2026 — AVZ-FUN-04D: instalado y publicado

- **Autorización:** activación agrupada del responsable (instalar, registrar doce relaciones, publicar y verificar). Código `0ed0b9d`, etiqueta `avz-fun-04d-candidato`, paquete `fun04d-0ed0b9d`.
- **Instalado** `20261223140000` en el proyecto de evaluación, sin usuarios registrando (último guardado 09:43 Lima; 03/12 sin sesiones).
- **Registradas** doce relaciones para el 03/12 y `QA-DEMO-E4`, pendientes, sin origen de ruta, vigentes hasta el 25/12 16:00 Lima. Compatibilidades activas: ninguna hasta que el operador guarde o confirme.
- **Comprobado en el servidor, en transacción revertida:** verificación válida → 12 activas; cambio de producto, ave, unidad o proveedor → bloqueada (4 de 4); cambio de cantidad → sigue activa y el límite se actualiza; línea no aprobada → ignorada; sin reservas. Tras revertir: 12 pendientes, sin límites ni sesiones del 03/12.
- **Sin cambios:** historial y sesiones (misma huella), inventario y reservas, miembros de `f2_eval_executor`, sin `create` residual. Funciones nuevas: 3 (242→245).
- **Publicado** `dpl_Fs34YCXUhFg91msi4q7remJs1tTX` en avelizafase2; 8 de 8 archivos coinciden con el manifiesto; la pantalla de acceso carga sin errores; la API expone `f2_eval_qa_relations` y rechaza llamadas anónimas.
- **No comprobado en la publicación:** el recorrido con sesión y el aviso en Pesadas (validados en local); la lectura del aviso solo admite una sesión real de la aplicación.
- **Recuperación:** reversión `20261223140000` del paquete (vuelve a las funciones de PES-05, conserva aprobaciones e historial) y, si hace falta, `dpl_ESaYLGHx183nFAXmEa6mMsLy7sv2`. La interfaz PES-05 funciona con o sin este SQL.
- **Conexión administrativa:** cerrada y archivo de contraseña eliminado.
- **Límites:** no pesar más de 200 jabas en total (las doce relaciones suman 203), no pesar gallina ni asignar con origen de ruta. Cambios en SharePoint posteriores a la última verificación no se detectan.
- **Fuera de alcance:** caída automática de pedidos y pedidos adicionales, a cargo de Codex.

## 23/12/2026 — AVZ-PES-05: activado y publicado

- **Publicado:** `pes05-8ce1ebb` en avelizafase2, despliegue `dpl_ESaYLGHx183nFAXmEa6mMsLy7sv2` (12:21 Lima). Anterior: `dpl_D8SP8XtPe2HtEvKov8hbRGUf15CF` (FUN-01). Los 8 archivos servidos coinciden con el manifiesto; la pantalla de acceso carga sin errores. No se hizo un recorrido con sesión en la versión publicada.
- **SQL instalado** en el proyecto de evaluación, en orden: `20261223100000`, `110000`, `120000`, `130000`. DES y reparto no se reinstalaron. Las cuatro funciones nuevas solo las ejecuta `authenticated`; las tres tablas nuevas tienen RLS y ningún acceso desde la API; la membresía de `f2_eval_executor` no cambió. Sesiones, historial e inventario quedaron idénticos. Sin guardados de usuarios en las dos horas y media previas.
- **Relaciones aplicadas: ninguna.** El ensayo pasó titular, sede y recepción y se detuvo por falta de aprobación; recepción intacta (200 jabas, 0 reservadas).
- **Vigencia:** habilitaciones y concesiones del 03/12 hasta el 25/12 a las 16:00 (Lima).
- **Conexión administrativa:** cerrada; archivo de contraseña eliminado.
- **Antes del recorrido:** sin relaciones aplicadas no se puede acreditar y el servidor no emite tickets. Orden: aprobar el detalle privado, abrir la conexión, el titular asigna solo líneas acreditables y guarda sin confirmar, ejecutar el script en 10 minutos, confirmar camiones. No pesar líneas sin acreditación (bloquean el ticket del cliente). Como la demanda supera la recepción, bajar el objetivo con un ajuste antes de pesar lo que no tenga cobertura.

## 23/12/2026 — AVZ-PES-05: cierre ajustado y autonomía de Pesadas (preparación)

- **Candidato:** `pes05-8ce1ebb` (tag `avz-pes-05-candidato-r2`), huella del manifiesto `c6888c03412a6b4f01457923e272341387b7a61f51f34e95dfc3b1d3683865c4`. Sustituye a PES-04 y a `pes05-2890c8d` (mismo código; la guía de este decía mal cómo se registran los límites). Guía: `docs/AVZ_PES_05_INSTALL.md`.
- **Cambios:** FUN-04C de Codex (`d5482fa`, solo archivos técnicos). El cierre conserva planificación, carga y diferencias y añade objetivo operativo y diferencia contra objetivo; el motivo se exige por cualquiera de las dos. El validador de la aplicación admite esos cierres. Pesadas muestra ambas diferencias; el chofer ve Programado, Objetivo ajustado (si difiere) y Cargado.
- **Pruebas (local, sintético):** tipos, pruebas focalizadas (`avzPes05` nueva), `desEvalStack --fun04`, y recorrido en pantalla: dos ajustes, pesada y acreditación, dos tickets, cierre, salida, recarga de la jornada y ruta del chofer.
- **Preparación QA pendiente:** pedidos del 03/12 leídos el 23/12 sin guardar nada. Ninguna relación está aprobada. La propuesta por línea está en la carpeta privada del equipo, fuera del repositorio. La recepción está en jabas de un producto sintético, así que toda relación es una correspondencia que se aprueba expresamente; las líneas en unidades no se proponen y las de un pedido sin cantidades no se pueden habilitar. La demanda en jabas supera las 200 de la recepción, que no se incrementa.
- **Condición del script de compatibilidades:** cada línea necesita un límite registrado en los últimos 10 minutos, y eso ocurre al **guardar una asignación**, no al abrir los pedidos. Orden: asignar y guardar, ejecutar el script, confirmar camiones. Las habilitaciones y concesiones vigentes vencen el 25/12 a las 16:00 (Lima).
- **Límite de recuperación:** `fun01` no puede recuperar una jornada con un cierre igual al plan pero distinto del objetivo ajustado.
- **Autorización (23/12):** instalar FUN-04 → 04B → 02 → 04C y publicar `pes05-8ce1ebb`, sin usuarios registrando. Las 12 relaciones sintéticas requieren además que se revise y apruebe el detalle privado; no incluir gallina ni pedidos sin cantidades; no incrementar la recepción.
- **Comprobaciones previas:** huellas correctas, puntos de modificación del cierre presentes en el servidor, sin objetos FUN instalados, sin guardados en la última hora al momento de revisar.
- **Recuperación compatible:** `recuperacion-pes05-eee19c1` (tag `avz-pes-05-recuperacion`), probada en local: recupera una jornada ajustada, cierra, autoriza la salida y vuelve a recuperar. No acredita ni ajusta.
- **Autonomía:** queda un paso administrativo (script de compatibilidades tras guardar el titular). Cambio mínimo propuesto, sin implementar, en `docs/AVZ_PES_05_INSTALL.md`.
- **Siguiente acción:** ver la sección de activación.
- **No incluido:** interfaz de pedidos adicionales y backend comercial (Codex).

## 23/12/2026 — AVZ-PES-04: integración operativa de Pesadas (candidato único, sin instalar ni publicar)

- **Código:** rama `claude/avz-est-02-20261223`, `fae2d01`. Archivos técnicos de Codex `bf2430c`/`b3fbedf` integrados en `0b9a47a` (sin documentación; su rama no se publicó ni modificó).
- **Excesos:** en el bloque de exceso, «Consultar recepciones para el exceso» y «Preparar fuente (no reserva)» (`f2_eval_prepare_qa_excess`); la fuente devuelta queda seleccionada y la reserva ocurre al guardar la pesada. La acreditación ordinaria sigue siendo posterior al guardado («Acreditar pesada (reserva ahora)»), también desde el detalle de la línea.
- **Ajustes:** en LISTA → cliente → línea: planificación original, objetivo, pesado, reservado, pendiente, diferencia, historial y «Guardar ajuste» con motivo (`f2_eval_adjust_load`, `f2_eval_load_adjustments`). El objetivo alimenta lista, progreso, pendientes, conciliación y cierre; el plan no cambia. Bloqueado con tickets, carga cerrada o salida.
- **Recorrido local real** (interfaz, Auth, PostgREST y SQL; datos sintéticos del 01/12): camión confirmado y cliente; pesada de 2 jabas acreditada; rechazo de objetivo 1; ajuste 3→2 recuperado tras recargar e iniciar sesión; 3 jabas acreditadas + 1 en exceso con fuente preparada; ajuste 3→4; dos tickets, cierre con motivos del ajuste, salida autorizada y ajuste bloqueado. Stock 500→494 sin reservas pendientes.
- **Otras pruebas:** tipos y focalizadas en verde; `desEvalStack --fun04` `FUN04_PASS`, `--fun04-setup` `FUN04_SETUP_PASS`, `--setup` con los tres SQL añadidos `QA_SETUP_PASS`.
- **`f2LiveContinuity`:** no era una regresión. Desde AVZ-PES-01 (`eb50b25`) la estación solo recibe camiones confirmados y la prueba nunca confirmaba uno. Se cambió ese paso; las comprobaciones posteriores (renovación de sesión, error de red, denegación, cierre de sesión) pasan.
- **Paquete:** `F2-LIVE-VERCEL/pes04-fae2d01`, `MANIFEST.sha256` = `9f9950b2100d3d218fff6ede95cfa68941ef0d819cac6218512ed6d150479846`. Etiqueta `avz-pes-04-candidato`. Orden SQL, compatibilidades QA, publicación y recuperación: [AVZ_PES_04_INSTALL](AVZ_PES_04_INSTALL.md) (copiado como `INSTALL.md` en el paquete).
- **Pendiente con Codex:** que `f2_eval_close_load` y la regla de exceso consideren el objetivo operativo; hoy comparan contra la planificación original y el chofer ve ese plan como «Programado».
- **Siguiente acción:** autorización para instalar los tres SQL, preparar `authorizedLines` de la jornada y publicar en una ventana sin usuarios registrando.

## 23/12/2026 — AVZ-PES-03: experiencia operativa de Pesadas (candidato, sin publicar)

- **Código:** rama `claude/avz-est-02-20261223`, `ba6a2f4` (archivos técnicos de Codex `ff310e4d`) y `70b7876` (interfaz). La rama de Codex no se publicó.
- **Pesadas:** selector «Camión confirmado» + botón **LISTA** junto a Proveedores/Módulos; panel flotante con clientes en orden de entrega y, por cliente, cada línea por separado (jabas, producto, sexo, envase/tara, densidad, proveedor y programado/pesado/pendiente/exceso). «Pesar esta línea» la lleva a la estación. Usa las asignaciones confirmadas existentes.
- **Precarga:** ave y densidad solo si la densidad está acreditada y la línea es de un único sexo (o gallina roja/doble). Sin dato no se preselecciona; el envase ausente se pide antes de agregar.
- **Espacio de trabajo:** encabezados y avisos compactados en Pesadas; aviso «N pesada(s) sin acreditar» visible con el desplegable cerrado.
- **Acreditación:** «Consultar recepciones» (`p_receipt` nulo) y «Acreditar pesada» sobre `f2_eval_accredit_qa_capture`; solo por acción del operador; la cobertura y el saldo se releen del servidor. Si la función no está instalada lo indica y sigue disponible «Vincular fuente».
- **Ajustes:** espacio de conciliación (planificado / pesado / diferencia) con «Solicitar ajuste» deshabilitado hasta el contrato de Codex. El camión confirmado no se desbloquea.
- **Pruebas:** `avzPes03` (nueva) y focalizadas de Pesadas/asignación/evaluación en verde; `desEvalStack --fun04` `FUN04_PASS`; comprobación visual 1366×768 en entorno local sintético (selector, lista, detalle, pesada, guardado, acreditación con la función ausente e instalada). `f2LiveContinuity` falla igual que antes de estos cambios (línea 36).
- **Paquete:** `F2-LIVE-VERCEL/pes03-70b7876`, `MANIFEST.sha256` = `b6d543c94f3272c5d04e21f6c0662b5a84f82c81d221d6c93282089a1f3b651f`. Etiqueta `avz-pes-03-candidato`. **No publicado** (la autorización del 23/12 cubre `fun01-3c76cf6`).
- **Pendiente con Codex:** (1) instalar `20261223100000_f2_fun_qa_accredit.sql` (no está en el orden de instalación ni en el paquete) y aprovisionar `authorizedLines` para la jornada de Roberto; (2) la acreditación previa de excesos: la función acredita pesadas ya guardadas, y la pesada en exceso exige la fuente antes de capturarla; (3) contrato de ajuste operativo. `scripts/ops/f2DesQaSetup.sql` cambia respecto de lo instalado (bloque opcional `authorizedLines`).
- **Límites:** sin SQL remoto; la precarga con densidad real no se comprobó visualmente (los datos locales no la traen).

## 23/12/2026 — AVZ-FUN-01: pedidos vacíos y puntos de integración

- **Cambio (`d46aaa8`, publicado):** en «Pedidos de clientes» se ocultan por defecto los pedidos sin ninguna cantidad (ni preventa) y sin carga asignada; casilla «Mostrar pedidos sin cantidades (N)». Siguen visibles los anulados, los de unidad sin equivalencia, densidad pendiente, cantidad inválida o solo preventa («No asignable», con motivo). «Todas», las zonas y la nota comercial cuentan lo que la lista muestra. La grilla de ventas y los datos comerciales no cambian.
- **Candidato:** `F2-LIVE-VERCEL/fun01-3c76cf6` (incluye EST-03; etiqueta `avz-fun-01-candidato`), `MANIFEST.sha256` = `dac4df4f209ff3d9338945f874cc21ad8a437798d0c56e9285eac4560aceed93`. SQL idéntico.
- **Publicado el 23/12 (10:36 Lima):** `fun01-3c76cf6` (incluye EST-03), despliegue `dpl_D8SP8XtPe2HtEvKov8hbRGUf15CF`, sin actividad desde las 10:03; los 8 archivos publicados coinciden con el manifiesto. Los paquetes anteriores no se publican. Recuperación compatible: `dpl_27wTz6wruSPNHwURyXrQVUdMRo9H` (`766ee8c`).
- **Pruebas:** tipos; `avzFun01`, `f2T2Board`, `f2IntegratedOrders`, `f2WeighingFlow` (ajustada: un pedido sin cantidades ya no aparece), `f2Int01Des`, `f2PhysicalCrate`, `f2T2Masters`, `avzEst02`, `f2AutomaticOrders`, `f2SelectiveOrdersMounted`, `rut01DeliveryUi`. `f2LiveContinuity` falla igual sin este cambio (línea 36).

### Puntos de integración del frontend (no implementados; usar los contratos existentes)
1. **Cambiar la carga tras confirmar el camión:** el bloqueo en pantalla sale de `confirmedTrucks(history)` (`SalesWorkspace.tsx`, `confirmedMap`) y se aplica en `T2AssignmentBoard` (`locked`, `closedTo`); la confirmación la decide el servidor vía `f2_eval_session_save` y `f2_eval_truck_status`. La pantalla de pesadas no tiene hoy una acción para editar asignaciones de un camión confirmado: necesita contrato del servidor (quién, hasta cuándo, con qué motivo) antes de habilitarla.
2. **Acreditar disponibilidad desde la aplicación:** `coverage.ts` ya lee `f2_eval_synthetic_bindings` y vincula con `f2_eval_bind_synthetic_source`; `CoveragePanel` lista las fuentes (`f2_eval_excess_sources`). Falta un contrato para **crear** la fuente: hoy solo lo hace `scripts/ops/f2DesQaProvision.mjs` con la contraseña de la base. El punto natural es una acción en `CoveragePanel`.
3. **Incorporar pedidos comerciales:** `AutomaticVerifiedOrders` y `DayAssignments` consultan `p07-verified-order-read`, que solo entrega los identificadores que autoriza `p07_verified_order_scope_v1` para la jornada. El cambio habitual es de ese alcance en el servidor; la pantalla ya carga todo lo autorizado.

## 23/12/2026 — AVZ-EST-03: integración de estabilización

- **Integrado:** sobre `claude/avz-est-02-20261223` (`aad9357`) se trasladaron solo los 6 archivos técnicos de `codex/avz-est-01-20261223` (`b5e04dd`) en `4506caf`, idénticos a los de Codex. No se trasladó su historial ni se subió su rama.
- **Qué añade:** los pedidos no verificados (409) muestran el número autorizado y motivos admitidos en texto legible, sin el cuerpo de la respuesta; siguen sin poder seleccionarse. No cambia permisos, servidor ni SQL.
- **Diagnóstico de Codex:** la causa concreta de los 409 del 22/12 no está acreditada (no se conservó el cuerpo ni el pedido). El 400 observado en `driver_my_routes` es `driver.profile_not_linked`, del chofer T1; no se acredita que sea del reparto T2.
- **Comprobación conjunta:** tipos y 8 pruebas focalizadas (incluidas las 3 de Codex). Pila local real (Auth, PostgREST, SQL; lector de pedidos sintético con un 409 forzado solo en la prueba): el pedido rechazado muestra su motivo y no se puede seleccionar; «Actualizar módulos» y el regreso a la ventana releen `f2_eval_ticket_modules` sin cerrar sesión. Los estados de ruta, la jornada recordada y la sincronización offline se comprobaron en la pila local en EST-02 (ese código no cambió) y en `avzEst02`/`rut01DeliveryUi`. No se emitió un ticket con el módulo nuevo ni se repitió despacho y reparto.
- **Paquete:** `F2-LIVE-VERCEL/estab03-06a5dc9` (código `4506caf`; etiqueta `avz-est-03-candidato`), `MANIFEST.sha256` = `de80621dcc65f4a215c8aa2a2a743e9937d53731429fb5581ec1f47e0fcd0b53`. SQL y scripts idénticos a `entrega03-766ee8c`. Sustituye a `estab02-b011d1e`, que no debe publicarse.
- **Publicación:** candidato único preparado y **no publicado**. En una ventana breve sin evaluación activa: comprobar el manifiesto y, desde la carpeta `evaluacion` del paquete, `npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects`. Después, quien tenga la aplicación abierta debe recargarla. No requiere SQL.
- **Recuperación principal:** `766ee8c`, que funciona con el SQL instalado: `npx --offline vercel@68.5.0 rollback dpl_27wTz6wruSPNHwURyXrQVUdMRo9H --scope alexiscasasrs-projects` (paquete de respaldo `F2-LIVE-VERCEL/entrega03-766ee8c`, etiqueta `avz-entrega-05-publicado`). `eca2964` (`dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij`) **no** está verificado como recuperación segura con las jornadas actuales.

## 23/12/2026 — AVZ-EST-02: estabilización y cierre de entrega (guía vigente para la evaluación; paquete y recuperación: ver AVZ-EST-03)

### Versión publicada
- **URL:** https://avelizafase2.vercel.app · despliegue `dpl_27wTz6wruSPNHwURyXrQVUdMRo9H` · código `766ee8c` (etiqueta `avz-entrega-05-publicado`).
- Verificado el 23/12: recompilar el código reproduce el paquete `entrega03-766ee8c/evaluacion` y los 8 archivos publicados, byte a byte.
- **No se republicó.** Las correcciones de abajo no están en la web.

### Jornada para Roberto: 03/12
10 pedidos en solo lectura; Roberto operador, pesador y supervisor; chofer «Sheldon chofer» (en pantalla «Chofer QA»); camión `QA-T2-E3` (100 jabas); módulo `bambues-M2`; recepción sintética `QA-DEMO-E4` (200 jabas); vence 25/12 16:00 (Lima). No usarla para pruebas técnicas. Las rutas del 02/12 y las jornadas anteriores se conservan.

### Guía del recorrido (versión publicada)
1. Ingresar como operador, elegir la jornada **03/12**, asignar pedidos a `QA-T2-E3` y confirmar el camión.
2. Pesar (balanzas simuladas) y pulsar **Guardar evaluación**.
3. Acreditar las fuentes (comando de abajo). Cambiar de pestaña y volver a **Pesadas**; vincular una fuente a cada pesada.
4. Cerrar las listas. Volver a ingresar para que aparezcan los módulos; emitir los tickets con `M2`.
5. Guardar evaluación, elegir «Chofer QA», cerrar la carga y autorizar la salida.
6. Ingresar como chofer, elegir **03/12** (cada vez que se ingrese), registrar entregas, rechazos con foto o «No atendida», y **Finalizar ruta**.

### Acreditación de fuentes (la ejecuta quien tiene la contraseña de la base)
```powershell
& 'C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\F2-LIVE-VERCEL\entrega05\acreditar-fuentes-20261203.ps1'
```
Borra el archivo de contraseña al terminar. Solo se comprobó su sintaxis; el comando que invoca funcionó el 22/12.

### Correcciones preparadas (`b011d1e`, sin publicar)
- Ruta del chofer: distingue consulta, sin ruta, acceso denegado, error del servidor, error de conexión y sin conexión, con «Volver a consultar».
- Jornada del chofer recordada por usuario en el dispositivo (el ingreso sigue siendo obligatorio), con «Ir a hoy» y aviso de registros sin enviar de otra jornada.
- Aviso de registros sin enviar, rechazados o enviados.
- Módulos de ticket: se releen al cambiar de vista o cerrar listas, al volver a la ventana y con «Actualizar módulos».
- **Pruebas:** tipos; `avzEst02`, `rut01DeliveryUi`, `f2DispatchDocs`, `f2Int01Des`; pila local sintética a 375 px sin desborde: sin ruta, registro sin conexión, recarga, reingreso, jornada recuperada, pendiente visible desde otra jornada y enviado. No se repitió la certificación de despacho y reparto. Los módulos de ticket se probaron con un doble, no en la pila.
- **Paquete:** `F2-LIVE-VERCEL/estab02-b011d1e` (`MANIFEST.sha256` = `c77c7e3a177db4053b583d295e97c4464abf91188bfe02fff203601b5c75d0d3`). El SQL es idéntico al instalado.

### Limitaciones conocidas
QA sintético; `integrationReady: false`; un dispositivo por ruta; sin correcciones ni anulaciones; una atención por parada; devolución pendiente de recepción en almacén; errores 400 y 409 en consola en investigación (Codex); un pedido del 02/12 quedó «no verificado».

### Recuperación
- Ver «Recuperación principal» en AVZ-EST-03. El SQL instalado se conserva.
- Cierre de la evaluación: `f2DesQaSetup.mjs --close` para 03/12 y 02/12 juntos, más `AVELIZA_PRIVATE/entrega05/roberto-supervisor-20261203.revoke.sql`.

### Estado del repositorio
- GitHub: `claude/avz-rut-02-integrado-20261222` hasta `78d8c65`; etiqueta `avz-entrega-05-publicado` en `766ee8c`; trabajo vigente en `claude/avz-est-02-20261223`. Sin fusión a `main`.
- Los commits locales `fdbc997`–`26303cf` no se subieron porque incluyen números de pedido; su contenido, sin ellos, está en `0f3bb5a`.

## 22/12/2026 — AVZ-ENTREGA-05: jornada 03/12 habilitada para Roberto

- **Aplicado:** 10 pedidos en solo lectura para Roberto y la cuenta de evaluación; Roberto operador/pesador (titular de la sesión) y supervisor; cuenta de evaluación supervisor; salida autorizable por Roberto; «Sheldon chofer», `QA-T2-E3`, `bambues-M2`, recepción sintética `QA-DEMO-E4` (200 jabas). Vence 25/12 16:00 (Lima). Sin asignaciones ni pesadas. Elevación temporal restaurada.
- **Conservado:** 01/12 (revisión 40, misma huella) y 02/12 (revisión 14, ruta cerrada). Sin cambios de código ni republicación. URL: https://avelizafase2.vercel.app
- **Fuentes, cuando Roberto confirme su camión y guarde:** `F2-LIVE-VERCEL/entrega05/acreditar-fuentes-20261203.ps1` (pide la contraseña y la borra; envoltorio no ejecutado todavía). Máximo 200 jabas.
- **Cierre, al terminar toda la evaluación:** `--close` de 03/12 y 02/12 más `AVELIZA_PRIVATE/entrega05/roberto-supervisor-20261203.revoke.sql`; `--close` desactiva módulo, camión, chofer y vínculo compartidos, así que no cerrar 02/12 antes.
- **Verificado en la web** con la cuenta de evaluación: 03/12 con 10 de 10 pedidos completos, 0 confirmados, revisión 0. El ingreso de Roberto a esta jornada no se probó.

## 22/12/2026 — AVZ-ENTREGA-04: instalado, publicado y recorrido conectado validado

- **Instalado** en el proyecto compartido (autorizado): cadenas DES y reparto de `766ee8c`, `DES_INSTALL_DONE` y `RUT_INSTALL_DONE`. Conexión por el pooler `aws-1-us-west-2`, rol `postgres`; contraseña escrita por el responsable.
- **Comprobado:** sesión del 01/12 (revisión 40), historial y recibos con las mismas huellas; sin roles temporales; `anon` sin ejecución en `f2_des*`/`f2_rut*`. Queda una sola membresía de `f2_eval_executor` en `postgres` (la de administración de la plataforma); desapareció otra previa que no daba herencia, `SET` ni administración.
- **Publicado:** `dpl_27wTz6wruSPNHwURyXrQVUdMRo9H` en https://avelizafase2.vercel.app; archivos idénticos al paquete `entrega03-766ee8c/evaluacion`.
- **Recuperación:** `npx --offline vercel@68.5.0 rollback dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij --scope alexiscasasrs-projects`; conservar el SQL.
- **Jornada QA 02/12:** 10 pedidos concedidos a operador (`net09_viewer`) y supervisor (Roberto), hasta 25/12 16:00 (Lima); `QA_SETUP_DONE` con elevación temporal en una transacción, restaurada; chofer «Sheldon chofer», camión `QA-T2-E3`, módulo A-M1, recepción `QA-DEMO-E3` (200 jabas sintéticas). Configuración y reversión de concesiones en `AVELIZA_PRIVATE/entrega04`.
- **Validado en la web publicada (02/12):** 45 jabas en `QA-T2-E3` (pesadas simuladas), 6 fuentes sintéticas, tickets `bambues-M2-1` y `-2`, carga cerrada, salida autorizada; el operador reingresó y recuperó lo guardado. Chofer: visita no atendida y segunda visita, entrega con rechazos y 2 fotos (imágenes generadas), recolocación de 2 jabas, entrega y cierre encolados sin conexión (simulada en el navegador, sin recarga) y sincronizados; cierre confirmado y entregas deshabilitadas.
- **Saldo final:** 42 aceptadas, 3 rechazadas, 2 recolocadas, 1 pendiente de recepción en almacén; fuente sintética en 155 de 200; sesión del 01/12 sin cambios.
- **Módulo de ticket:** la sede es `bambues` (no `A`); se habilitó `bambues-M2`.
- **Observaciones:** módulos autorizados con la pantalla abierta solo aparecen al volver a ingresar (fuentes: al cambiar de vista); sin ruta, el chofer ve «Buscando su ruta…»; un pedido del 02/12 quedó «no verificado» (409); errores 409/400 en consola sin origen identificado.
- **La ruta del 02/12 quedó cerrada.** Un recorrido completo nuevo requiere preparar otra jornada QA. Acceso QA hasta 25/12 16:00 (Lima); concesiones del 01/12 hasta 23/12 23:59.
- **Al terminar la evaluación:** `f2DesQaSetup.mjs --close` (requiere reconectar con `entrega04/conectar.ps1`) y borrar `.aveliza-pgpass`. El archivo ya fue borrado al cierre de esta validación.

## 22/12/2026 — AVZ-ENTREGA-03: checkpoint vigente (sin instalar, publicar ni subir)

**Código `766ee8c`** (rama `claude/avz-rut-02-integrado-20261222`). Paquete local `F2-LIVE-VERCEL/entrega03-766ee8c` (`compatible/`, `evaluacion/`, `sql/`; `MANIFEST.sha256` = `3398709e133f398680b0cb0532940b023f760aec080577c7b554bf7c61f5b9fb`). Sustituye a `16a202b`, a los paquetes `entrega02-*` y a los procedimientos de las secciones siguientes.

**Segunda visita (confirmada por Roberto).** Una parada NO ATENDIDA admite su atención mientras la ruta siga abierta. La visita fallida conserva fecha y hora del dispositivo, motivo e identidad; la atención tiene registro propio sobre el mismo pedido y parada. No mueve saldo ni duplica pendiente; tras el cierre confirmado no hay entregas. Se conserva: una atención con producto por parada (tras una entrega parcial no hay otra) y una sola visita fallida registrada por parada.

**Comprobado (local, PostgreSQL 17.6, datos sintéticos).** `--rut-unattended` (sin movimiento de saldo, segunda visita completa y con rechazo parcial, sin conexión, respuestas perdidas sin duplicados, antecedente intacto, rechazo tras cierre), `--rut-unattended --insufficient`, `--rut`, `--setup` (`QA_SETUP_PASS`), `f2_des_hosted_topology.mjs --destination` (`DES_DESTINATION_PASS`: parte de `236000`; fallo en cada candidato restaura el estado; sin permisos temporales), pruebas de reparto, `tsc` y compilación de ambos paquetes. No ensayado contra el destino real; recorrido DES no repetido.

**Recuperación sin conexión (aplicación integrada, navegador a 375 px).** Sin conexión: entrega con rechazo y foto, no atendida y finalización; recarga; ingreso de la misma cuenta y selección de la misma jornada: se recuperó todo, se envió y el cierre quedó confirmado. No se guardan credenciales. **Indicar al chofer:** ingresar con la misma cuenta, **elegir la misma jornada** (el selector abre en la fecha de hoy) y, si quedan envíos, pulsar «Sincronizar». No borrar los datos del navegador. Recargar sin conexión no permite ingresar. La prueba fue antes del cambio de segunda visita, que no modifica persistencia ni recuperación.

### Intervenciones humanas antes de la ventana
1. Autorizar la instalación, la publicación y, aparte, el uso de `--transient-role` en el proyecto compartido (el ensayo de los comandos también conecta y escribe dentro de una transacción que se revierte).
2. Confirmar la jornada de la demostración. La conformidad para avanzar más allá del 01/12 no abre jornadas; los registros del 01/12 se conservan.
3. Verificar las concesiones de lectura de pedidos del operador para esa jornada: el checkpoint del 15/12 registra vencimiento el **23/12 23:59 (Lima)**. Los comandos siguientes no las crean.
4. Cuentas: operador, supervisor, chofer y administrador, distintas y ya existentes. Contraseña de base: la pone el responsable.
5. Ventana sin usuarios operando.

### Instalación (no reinstalar `236000`; `236100` se conserva)
En PowerShell, desde `F2-LIVE-VERCEL/entrega03-766ee8c`: `sha256sum -c MANIFEST.sha256` (Git Bash), y en `sql/`:
```powershell
$env:PES_PSQL='C:\Program Files\PostgreSQL\18\bin\psql.exe'
$env:PGHOST='<host>'; $env:PGUSER='postgres'; $env:PGDATABASE='postgres'; $env:PGSSLMODE='require'; $env:PGPASSWORD='<la escribe el responsable>'
node scripts/ops/f2DesInstall.mjs
node scripts/ops/f2DesInstall.mjs --rut
node scripts/ops/f2DesInstall.mjs --apply --host $env:PGHOST
node scripts/ops/f2DesInstall.mjs --rut --apply --host $env:PGHOST
```
Las dos primeras llamadas son ensayo. Si falla `--rut --apply`, DES queda instalado y compatible con la aplicación publicada.

### Configuración (mismo directorio y variables)
Plantilla `scripts/ops/f2DesQaSetup.example.json`; la copia a completar está en `AVELIZA_PRIVATE/entrega03/qa-setup.json` (fuera del repositorio). `expiresAt` como máximo a 72 h.
```powershell
$cfg="$env:LOCALAPPDATA\AVELIZA_PRIVATE\entrega03\qa-setup.json"
node scripts/ops/f2DesQaSetup.mjs --config $cfg --host $env:PGHOST
node scripts/ops/f2DesQaSetup.mjs --config $cfg --host $env:PGHOST --apply
node scripts/ops/f2DesQaSetup.mjs --status --day <jornada> --host $env:PGHOST
```
Tras confirmar cada camión (fuentes con categoría, necesarias para recolocar):
```powershell
node scripts/ops/f2DesQaProvision.mjs --host $env:PGHOST --day <jornada> --receipt QA-DEMO-E3 --product PRODUCT-QA --category <categoría sintética>
```
Añadir `--transient-role` solo si el comando informa falta de privilegios y está autorizado. Al terminar, retirar los permisos de la jornada sin borrar historial y limpiar la contraseña:
```powershell
node scripts/ops/f2DesQaSetup.mjs --config $cfg --host $env:PGHOST --close --apply
Remove-Item Env:PGPASSWORD
```

### Publicación y recuperación
La aplicación publicada sigue funcionando mientras se instala el SQL. Después, desde `entrega03-766ee8c/evaluacion`:
```powershell
npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects
```
Si la evaluación falla, volver a la publicación anterior (o publicar `compatible/` con el mismo comando desde esa carpeta):
```powershell
npx --offline vercel@68.5.0 rollback dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij --scope alexiscasasrs-projects
```
Conservar el SQL instalado; las reversiones se niegan si hay historial y no se borran datos para revertir.

### Guía de demostración
| Paso | Quién | Acción | Qué mostrar |
|---|---|---|---|
| Recepción | preparación | la crea la configuración (`QA-DEMO-E3`, 200 jabas sintéticas) | saldo disponible |
| Asignación | operador | asignar pedidos al camión, confirmar asignación y chofer | programación del tráiler |
| Pesadas | operador | registrar pesada por pedido y cerrar lista | programado frente a pesado |
| Tickets y salida | operador y supervisor | emitir tickets, cerrar carga, autorizar salida; ejecutar el comando de fuentes | ticket y orden de salida |
| Reparto | chofer | ingresar, elegir la jornada | paradas del camión |
| Parcial y rechazo | chofer | parada 1: aceptar parte, rechazar parte con motivo y foto | saldos separados |
| Recolocación | chofer | recolocar lo devuelto de la parada 1 en el pedido de la parada 2 (mismo producto) | origen conservado |
| Entrega | chofer | parada 2: entrega | |
| No atendida y 2.ª visita | chofer | parada 3: «No atendida…» con motivo; más tarde registrar su entrega | antecedente y atención en el historial |
| Sin conexión | chofer | cortar datos, registrar la última atención, «Cierre» → «Finalizar ruta» | pendiente, no confirmado |
| Sincronización | chofer | reconectar (o reingresar con la misma jornada) | cierre confirmado por el servidor |
| Retorno | chofer | «Cierre» | retorno pendiente de recepción; sin ingreso a almacén |

Se necesitan tres pedidos; con dos, la parada 2 sirve también para la visita fallida y la segunda visita. Ensayo local desde cero (sin proyecto compartido): `node scripts/qa/desEvalStack.qa.mjs --serve --demo`.

**Límites abiertos.** `integrationReady:false`; solo QA sintético; un dispositivo por ruta; corrección y anulación cerradas; sin pedido rápido; reprogramación, cancelación y recepción de retornos fuera de alcance.

## 22/12/2026 — AVZ-ENTREGA-02: candidato de evaluación cerrado (sin instalar ni publicar)

Código `ac98dcb`. Paquete local `F2-LIVE-VERCEL/entrega02-ac98dcb` (`MANIFEST.sha256`): `compatible/`, `evaluacion/`, `sql/`. Manifiesto: `docs/AVZ-INT-PREFLIGHT-manifiesto.md`. Sustituye los paquetes y la ventana descritos en AVZ-ENTREGA-01.

**Cambios.** (1) El servidor rechaza cerrar con paradas sin resolver (`RUT_STOPS_PENDING`, 409): resuelta = atención con producto aceptado o rechazado. Regla conservadora pendiente de confirmación. (2) El contrato no permite registrar «no atendida»; propuesta aparte en `supabase/proposals/avz_rut_parada_no_atendida.sql`, no instalada ni conectada. (3) El usuario con rol `driver` accede al reparto desde la aplicación con `VITE_F2_DELIVERY=true` (apagado por defecto). La página local `scripts/qa/desStack/rut.html` sigue disponible.

**Comprobado.** `desEvalStack.qa.mjs` (`DES_EVAL_STACK_PASS`), `--rut` (`RUT_INTEGRATED_PASS`, incluye el rechazo de cierre por llamada directa), `--rut-unattended` (propuesta), pruebas de reparto, `tsc` de la aplicación y compilación de ambos paquetes. En navegador: ingreso del chofer desde la aplicación a 375 px y bloqueo de cierre. El paquete `compatible` no contiene `f2_rut_*` y nombra las mismas funciones que el paquete compatible anterior. `tests/f56a1/f2_des_hosted_topology.mjs` no se repitió.

**Instalación (requiere autorización expresa).**
1. Conformidad sobre la evaluación del 01/12; nadie operando.
2. En `entrega02-ac98dcb/sql`: `node scripts/ops/f2DesInstall.mjs` y `... --rut` (ensayo).
3. Con `PGHOST`, `PGUSER=postgres`, `PGDATABASE` y la contraseña puesta por el responsable: `node scripts/ops/f2DesInstall.mjs --apply --host $env:PGHOST`, y después `node scripts/ops/f2DesInstall.mjs --rut --apply --host $env:PGHOST`. Si falla la segunda, la primera queda instalada y es compatible con la aplicación publicada.
4. Habilitar datos: jornada, operador y supervisor, `des_exit_scope`, `des_ticket_modules`, vehículo y chofer T2, ingreso sintético. Cuenta del chofer con rol `driver`. Vínculo (sin pantalla), con el administrador real como autor:
   `begin; select set_config('request.jwt.claims','{"sub":"<uuid admin>"}',true); insert into public.f2_rut_driver_links(profile_id,driver_id) values('<perfil chofer>','<chofer T2>'); commit;`
5. Tras confirmar cada camión, fuentes con categoría: `node scripts/ops/f2DesQaProvision.mjs --host $env:PGHOST --transient-role --day <jornada> --receipt <recepción> --product <producto> --category <categoría sintética>` (desde el repositorio).
6. Desde `entrega02-ac98dcb/evaluacion`: `npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects`.

**Recuperación.** Frontend: `npx --offline vercel@68.5.0 rollback dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij --scope alexiscasasrs-projects`; o publicar `compatible/`. SQL: conservar instalado; las reversiones solo proceden sin historial, en orden inverso, y sus guardas lo impiden después. No borrar datos para revertir.

**Límites que siguen abiertos.** `integrationReady:false`; solo QA sintético; un dispositivo por ruta; corrección solo local y anulación cerrada; sin pedido rápido; retorno pendiente de recepción; el servidor solo valida firma y longitud de imagen; unidades distintas de jabas sin pantalla. La aplicación no conserva la sesión al recargar: recargar sin conexión pide ingresar de nuevo (la cola permanece en el dispositivo). El paquete `evaluacion` añade `img-src 'self' blob:` a la CSP para previsualizar fotografías.

## 22/12/2026 — AVZ-INT-05: reparto conectado en evaluación local (sin publicar ni instalar)

Rama `claude/avz-rut-02-integrado-20261222`: merge de `58f0e23` (Codex, `codex/avz-rut-02a`, sin modificar su rama) sobre `792401e`; conserva el aprovisionamiento de `56e32ee`.

**Conectado.** `serverTransport.ts` llama a `f2_rut_route`, `f2_rut_photo`, `f2_rut_submit` y `f2_rut_close_route` con la sesión del chofer; `ConnectedDeliveryApp.tsx` construye la ruta del servidor (parada por pedido, una línea por pesada, unidad jabas) y la guarda para trabajar sin conexión. La cola IndexedDB, la idempotencia y las fotografías pendientes se conservan.

**Reglas.** Motivo adicional obligatorio cuando programado − aceptado − rechazado − diferencia ya justificada al cerrar la carga no es cero; lo no presentado conserva su asignación; recolocación solo desde una devolución y hacia otro pedido con el mismo producto; sin pedido rápido. Disponibilidad QA (`qaReady`) separada de la operativa (`integrationReady:false`); SQL mínimo en `20261223070000` (ver contrato).

**Fotografías.** El cliente las decodifica y vuelve a codificar antes de aceptarlas; una imagen dañada se rechaza al tomarla. El servidor sigue comprobando solo firma y longitud: no acredita que la imagen se pueda decodificar si el envío no sale de este cliente.

**Comprobado (entorno sintético local, PostgreSQL 17.6 + Auth + PostgREST).** `node scripts/qa/desEvalStack.qa.mjs --rut`: `RUT_INTEGRATED_PASS` (salida autorizada, chofer vinculado, parcial con rechazo y foto sin conexión, respuesta perdida y recarga sin duplicar, recolocación, motivo de diferencia, cierre idempotente, stock sin cambios, reversión y reinstalación del SQL nuevo). Recorrido de despacho `DES_EVAL_STACK_PASS`; pruebas de reparto y compilaciones correctas. En navegador a 375 px: ingreso, imagen dañada rechazada, registro sin conexión, envío al reconectar y cierre, sin errores de consola. Repetir a mano: `--serve --rut` y abrir `scripts/qa/desStack/rut.html`.

**Límites y bloqueos.**
- Ningún candidato `20261223*` está instalado en el proyecto compartido; instalarlos, igual que usar la elevación temporal allí, requiere autorización específica.
- La pantalla conectada solo está montada en la página local de QA; no está en la aplicación publicada.
- El vínculo chofer–usuario no tiene pantalla (en el fixture se inserta por SQL).
- Operación real sigue cerrada: identidad de cliente, categorías de producto, unidades distintas de jabas, pedido rápido y recepción del retorno.
- Un dispositivo por ruta; solicitud de corrección solo local.
- Cierre con paradas sin atender: resuelto en AVZ-ENTREGA-02.

## 22/12/2026 — AVZ-RUT-02B: reparto adaptado a las respuestas funcionales (local, sin publicar)

Rama `claude/avz-rut-02-integrado-20261222`. Solo el cliente de reparto (`src/features/driverRepartoT2/mobile/`), que sigue usando ruta ficticia y receptor simulado; no forma parte del build publicado. Despacho y backend de Codex sin cambios.

- Presentado calculado; motivos múltiples con cantidad; cantidades y saldos separados con historial de cada devolución; fotografía obligatoria como antes.
- Motivo de diferencia (propuesto) y solicitud de corrección: quedan en el dispositivo, no viajan. Cierre de ruta: vista de lectura, botón deshabilitado.
- Regla que cambia: lo devuelto ya no puede recolocarse como «carga inicial».
- Pruebas: `rut01Delivery`, `rut01DeliveryUi`, `rut01Idb`, modelo QA y `tsc` acotado, sin fallos.
- Falta para integrar: contrato estable de Codex (ruta con identidad de cliente, envío, saldo) y acordar la extensión; detalle en la sección 0 de `docs/AVZ-RUT-01-contrato-sincronizacion.md`.

**Elevación temporal del comando de QA** (aceptada con la condición de que no haya alternativa sencilla; ejecución en el proyecto compartido **no** autorizada): comprobado en la pila local que `postgres` lee las tablas privadas pero no puede escribirlas ni darse un permiso sobre ellas (no es su dueño). Sí existe una alternativa más específica: una función `security definer` de `f2_eval_executor` ejecutable solo por `postgres`. Exige instalar un SQL nuevo y mover allí las comprobaciones; no se desarrolló ni se probó. Si la transacción falla, la concesión se revierte con ella.

## 22/12/2026 — AVZ-ENTREGA-01: candidato integrado listo para validación funcional (sin publicar)

Rama `claude/avz-rut-02-integrado-20261222` (sobre `94830ae` y `79b4511`). Sin push, publicación, permisos ni SQL remoto en este incremento. Funcionalidad congelada salvo un defecto bloqueante corregido.

### QA integrado local (pantallas reales)

`node scripts/qa/desEvalStack.qa.mjs --serve` (requiere Docker; `DES_DEMO_CREDENTIALS=<archivo>` escribe el acceso sintético, `DES_DEMO_MINUTES` limita la duración, `DES_DEMO_STOP=<archivo>` lo detiene al crearlo; `DES_DEMO_FLAGS=published` usa solo los seis indicadores publicados). Abre `http://127.0.0.1:5190/scripts/qa/desStack/app.html`. Auth, PostgREST y SQL son reales; son sintéticos el lector de pedidos (SharePoint), las rutas T1 (`scripts/qa/desStack/t1.sql`) y la disponibilidad. La fuente sintética la crea el administrador después de confirmar cada camión, con el comando de abajo. Cada ejecución usa su propia carpeta temporal para el acceso y la orden de parada (se imprimen al arrancar).

Recorrido hecho a mano en el navegador el 22/12: recepción (20 jabas, guardada en servidor) → programación T1 visible → asignación de 3 pedidos / 13 jabas → confirmación → 6 pesadas simuladas (en ese recorrido las fuentes se acreditaron aún automáticamente) → 6 fuentes vinculadas → tickets A-M1-1 a A-M1-3 → cierre de carga con chofer → salida autorizada. No está automatizado como prueba de navegador. Orden para repetirlo: **agregar el vehículo desde «Vehículo del maestro» antes de asignar** (no usar los camiones ficticios).

### Fuentes sintéticas (un comando, aceptado para la validación funcional)

Demostración local, después de confirmar el camión: `node scripts/ops/f2DesQaProvision.mjs --local --day 2026-12-01 --receipt eval-receipt --product PRODUCT-QA`. Con varias recepciones, repetirlo por producto con `--lines <línea,...>`. `--dry-run` comprueba sin guardar.

Reutiliza `des_qa_provision_source`. Cubre las asignaciones confirmadas y sin salida; exige recepción `SYNTHETIC_QA` en jabas, producto igual al de la recepción, origen `QA:` por cada origen del plan y saldo para el total pendiente; repetirlo no duplica; no escribe inventario. El producto comercial de cada línea no está guardado en la base: qué líneas reciben cada recepción lo declara el administrador.

**Proyecto compartido (no probado allí, requiere autorización):** `--host <PGHOST>` en lugar de `--local`. La función privada exige un superusuario o heredar `f2_eval_executor`, y `postgres` no cumple ninguna de las dos: tal como está instalada en la cadena, el administrador no puede llamarla directamente. Por defecto el comando se niega (`DES_QA_PROVISION_NEEDS_TRANSIENT_ROLE`). Con `--transient-role` hereda ese rol solo dentro de su propia transacción y deja las membresías como estaban (lo comprueba antes de confirmar); es una elevación temporal que debe aceptarse expresamente.

Prueba: `node scripts/qa/desEvalStack.qa.mjs` (`DES_EVAL_STACK_PASS`, con el comando ejecutado como `postgres`); además se ejecutó `--local` contra el servidor de demostración.

Corregido en el arnés: los procesos `--serve` quedaban vivos tras detenerlos porque el temporizador del límite seguía pendiente.

### Defecto corregido

Con las acciones DES encendidas se podía confirmar un camión sin vehículo T2; el cierre fallaba después con `DES_VEHICLE_REQUIRED` y la confirmación no admite cambios. La pantalla ahora impide confirmar y explica qué hacer. Un camión ya confirmado sin vehículo no puede cerrar su carga: usar otra jornada.

### Paquetes (carpetas locales en `F2-LIVE-VERCEL`, con manifiesto SHA-256)

| Paquete | Indicadores | Uso |
|---|---|---|
| `publicacion-entrega01-compatible-20261222` | los seis publicados | SQL instalado hoy |
| `publicacion-entrega01-des-20261222` | los seis más `VITE_F2_T2_MASTERS`, `VITE_F2_TRUCK_CONFIRM`, `VITE_F2_DES_ACTIONS` | solo tras instalar la cadena |

Con los indicadores apagados, el recorrido por las vistas no llamó a ninguna función T2/DES nueva (comprobado en el servidor local; el paquete solo añade al texto compilado tres nombres de función protegidos por `VITE_F2_DES_ACTIONS`). Recuperación: despliegue publicado `dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij` (`eca2964`), intacto.

### Ventana única de instalación (requiere autorización expresa)

1. Conformidad sobre la evaluación del 01/12 y ningún usuario operando.
2. `node scripts/ops/f2DesInstall.mjs` (ensayo, no aplica).
3. Con `PGHOST`, `PGUSER` (rol `postgres`), `PGDATABASE` y la contraseña puesta por el responsable: `node scripts/ops/f2DesInstall.mjs --apply --host $env:PGHOST`. Ante un fallo revierte lo aplicado. Incluye `20261222236000`, ya aplicado: la cadena se ensayó encima de él (`DES_EVAL_STACK_PASS`).
4. Habilitar datos (ver bloqueos) y verificar.
5. Desde `publicacion-entrega01-des-20261222`: `npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects`.
6. Recuperación del frontend: `npx --offline vercel@68.5.0 rollback dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij --scope alexiscasasrs-projects`.

### Bloqueos reales

- Conformidad del 01/12 y autorización de la ventana y de la publicación.
- Datos de habilitación, a definir con sus valores: jornada, operador y supervisor vigentes, permiso de salida (`des_exit_scope`), módulo de ticket (`des_ticket_modules`), vehículo y chofer en los maestros T2 vinculados a la sede, e ingreso sintético con saldo.
- **Tickets:** exigen una fuente sintética acreditada por asignación que crea el administrador después de confirmar el camión. En el proyecto compartido el comando necesita `--transient-role` (ver arriba).

### Limitaciones pendientes

Reparto y cierre de ruta esperan los contratos de servidor de Codex (protocolo 2). El rechazo de revisión antigua en el proyecto compartido no se probó con un usuario real. Menores, pospuestas: hora en formato técnico al confirmar camión; la lista dice «maestro (T1)» aunque muestre vehículos T2.

Pruebas de este incremento: `tsc` acotado, `f2EvaluationWorkspace`, `f2Int01Des`, `f2T2Board` y la cadena de instalación completa, todas conformes.

## 22/12/2026 — corrección `20261222236000` aplicada en el proyecto compartido (autorizada)

- Aplicado solo ese candidato (SHA-256 `dcc184ae…01fa9`, reversión `a3021304…1039c44`), sobre la función instalada, sin guardados activos (último: 21/12 12:52 Lima).
- `f2_eval_session_save`: md5 `912633aa…` → `c2f33610…`; único cambio `40001` → `PT409`. Dueño, ACL, configuración y membresías iguales. Ensayado antes en una transacción revertida, incluida la reversión exacta.
- Sesión del 01/12 intacta: revisión 40, 40 filas de historia y 40 recibos con las mismas huellas.
- Rechazo por revisión antigua verificado en la pila local sobre una definición idéntica (`desEvalStack.qa.mjs --installed`): HTTP 409, sin escritura ni reintentos. No se ejercitó con una sesión real en el proyecto compartido.
- La web publicada (`eca2964`) trata el estado 409 como rechazo. Definición anterior guardada fuera del repositorio; también se recupera con la reversión.
- La cadena DES sigue incluyendo `20261222236000` (convierte sus funciones nuevas). Su reversión se ajustó para que, dentro de la cadena, el guardado conserve `PT409`; la huella del manifiesto cambia.

## Checkpoint local 22/12/2026 — AVZ-RUT-02, contrato integrado de reparto (rama `claude/avz-rut-02-integrado-20261222`, sin publicar)

- Base: despacho `94830ae` más reparto `24b027f` (incluye `c6a8a2d`). Las ramas originales se conservan.
- Contrato único `docs/AVZ-RUT-01-contrato-sincronizacion.md`, protocolo 2: una atención por cliente, presentado/aceptado/rechazado por producto, devolución vinculada y atómica, recolocación con procedencia, ruta y saldo inicial derivados del cierre y la autorización, vínculo cuenta–chofer T2. La nota `solicitud-esquema` quedó incorporada y eliminada.
- Cliente y simulador adaptados: la entrega ya no se limita a lo programado y el rechazo se envía (antes quedaba retenido). Solo datos ficticios; `rut01-mobile` no forma parte del build publicado.
- Pruebas: `rut01Delivery`, `rut01DeliveryUi`, `rut01Idb` (Edge, IndexedDB real), modelo QA y compilación de tipos de los archivos de reparto: PASS. Las capturas de `docs/evidence/avz-rut-01b/` son de la versión anterior.
- Siguiente (Codex): backend según las secciones 2 a 8 y 11. Dependencia abierta: identificador estable de cliente (hoy las listas guardan texto). Pendientes funcionales en la sección 10.
- Sin SQL, instalación, usuarios reales ni publicación.

## Checkpoint local 22/12/2026 — AVZ-RUT-02, contrato de reparto (rama `claude/avz-rut-02-contrato-20261222`, sin publicar)

- Solo documentación: `docs/AVZ-RUT-01-solicitud-esquema.md` pasa a ser el contrato de reparto sobre cierre, ticket y autorización de DES. Parte de `c6a8a2d`; sin SQL ni cambios de cliente.
- Pendiente: revisión de Codex y las preguntas funcionales del final del documento.

## Checkpoint local 22/12/2026 — AVZ-RUT-01, parcial con rechazo y devolución vinculada (rama `claude/avz-rut-01-02-20261222`, sin publicar)

- Rama independiente desde `8e047ff` más la corrección de `rut01Idb` (`9bb4cc4`); no incluye los cambios de despacho (`7a097d2`).
- Parcial: aceptado y rechazado por producto. Todo rechazo crea una devolución vinculada con motivo y fotografía, que no mueve el saldo.
- El protocolo 1 no se modificó; lo que no puede expresar queda retenido en el dispositivo. Solicitud a Codex en `docs/AVZ-RUT-01-solicitud-esquema.md`.
- Validación: `rut01Delivery`, `rut01DeliveryUi` y `rut01Idb` en PASS; tipos del módulo móvil y build local correctos. Despacho sin cambios: no se repitieron sus pruebas.
- Evidencia: `docs/evidence/avz-rut-01b/`.

## Checkpoint local 22/12/2026 — AVZ-INT-04B, cierre integrado (rama `claude/avz-gui-01-02-20261221`, sin publicar)

- Código y SQL en `fef4cd6`. No instalado; sin cambios remotos; sesión del 01/12 sin intervenir.
- Validación: topología en PostgreSQL 17.6 con carreras, recorrido local con Auth y PostgREST, `f2Int01Des`, regresiones de persistencia y operaciones, tipos acotados y `build:f2-live`.
- Atención: defecto vigente en el destino con revisiones antiguas (`40001` en PostgREST 14.5) y ruptura de la app publicada si se instala `20261222140000` antes de publicar la compatible.
- Resultado, procedimiento, recuperación, QA y decisiones pendientes: sección AVZ-INT-04B de `docs/AVZ-DES-02A-contrato.md`; huellas en `docs/AVZ-INT-PREFLIGHT-manifiesto.md`.
- Para Codex: cambian el código SQL del conflicto de revisión, el permiso de bloqueo y el disparador de compromisos.
- Siguiente: contrato de reparto. Sin autorizaciones remotas vigentes para este frente.

## Checkpoint local 22/12/2026 — AVZ-INT-04, consolidación y preflight (rama `claude/avz-gui-01-02-20261221`, sin publicar)

- Base `7a097d2` + merge local `1b781b9` de `b0b173b`; código y SQL en `010104a`. Rama y worktree de Codex sin modificar; RUT-01 independiente en `c6a8a2d`.
- Cobertura por `f2_eval_synthetic_bindings`, sin almacenamiento local ni revinculación al recargar; reintento solo del operador.
- SQL nuevo local: ventana de instalación, compromisos por fuente y acceso para `postgres` sin superusuario. No instalado.
- Validación: `f2Int01Des`, regresiones F2 afectadas y `build:f2-live` en PASS; tipos acotados sin errores; `f2_des_hosted_topology.mjs` en PASS con PostgreSQL 18 local, con y sin RLS en sedes.
- Dictamen, límites y siguiente acción: sección AVZ-INT-04 de `docs/AVZ-DES-02A-contrato.md`; huellas en `docs/AVZ-INT-PREFLIGHT-manifiesto.md`. Sin autorizaciones remotas vigentes para este frente.

## Checkpoint local 22/12/2026 — AVZ-INT-03, integración final del despacho T2 (rama `claude/avz-gui-01-02-20261221`, sin publicar)

- Base `9bb4cc4` + merge local `4af9984` del checkpoint de Codex `93eec3d1b151638a20bdfa3790335ba0f3adcfe2` (DES-02A.5), sin modificar su SQL ni su worktree. RUT-01 sin cambios.
- Módulos: selector solo con los que devuelve el servidor; sin ingreso manual ni respaldo; lista vacía impide emitir.
- Cobertura ordinaria: se guarda la pesada y después se vincula la fuente; estados pendiente y acreditada; reintento y recuperación tras recarga sin duplicar. Datos sintéticos, sin lotes reales.
- Tickets obligatorios (confirmado por Roberto): sin ticket de todo lo cargado no se autoriza; lo pendiente de cargar y justificado no bloquea. Propuesta solo de pantalla: no emitir sin cobertura.
- Validación: `f2Int01Des` ampliada, pruebas focalizadas F2 y las tres de RUT-01 en PASS; tipos acotados sin errores; `build:f2-live` correcto; indicadores apagados por defecto. No se ejecutaron las pruebas SQL de Codex ni se certifica concurrencia.
- Evidencia: `docs/evidence/avz-int-03/`. `avz-int-02/pesadas-y-salida.png` muestra el texto anterior de la regla y queda superada.
- Paquete de QA, dependencias y solicitudes a Codex: `docs/AVZ-INT-03-paquete-qa.md`.

## Checkpoint local 22/12/2026 — AVZ-INT-02, consolidación de despacho T2 (rama `claude/avz-gui-01-02-20261221`, sin publicar)

- Base `4b3ee91` + merge local `875a948` del checkpoint de Codex `8b26d24905635168c982781c92050de1492b1300` (DES-02A.4), sin modificar su SQL ni su worktree. RUT-01 sin cambios de código.
- Contratos: DES-02A.4 mantiene las firmas y respuestas. Se traducen los rechazos nuevos de consumo ordinario/excedente y de inmutabilidad. La disponibilidad ordinaria solo se comprueba al autorizar la salida.
- Correlativo a seis dígitos solo en el documento; identificador, recibos y claves de idempotencia sin cambios.
- Motivos de diferencia: borrador en `localStorage` por usuario, sede, jornada y camión, con la revisión en que se escribió; se advierte si difiere y se elimina solo cuando el servidor devuelve el cierre aceptado. No hay regla de retención definida.
- Módulos: selector preparado, hoy ingreso manual; solicitud a Codex en `docs/AVZ-INT-02-solicitud-modulos.md`.
- Pesadas: se distinguen pendientes de cargar, cargadas sin ticket y documentadas. Bloquear la salida por pesadas sin ticket queda pendiente de confirmación funcional; el servidor no lo hace.
- Validación: `f2Int01Des`, pruebas focalizadas F2, `rut01Delivery`, `rut01DeliveryUi` y `rut01Idb` en PASS; tipos acotados a `src/f2Live/main.tsx` sin errores; `build:f2-live` correcto. No se ejecutaron las pruebas SQL de Codex (`tests/f56a1`).
- `rut01Idb.qa.mjs` fallaba porque dejaba abiertos sus navegadores headless y las páginas antiguas se recargaban contra la ejecución siguiente. Se corrigió solo la prueba (cierra los procesos de su propio perfil temporal); PASS dos veces seguidas, sin procesos residuales. El código de reparto no cambió.
- Instalación coordinada (no ejecutada): orden SQL del contrato DES; luego habilitación sintética (jornada, pesador, `des_exit_scope`, `des_ticket_modules`, vínculos de disponibilidad); `VITE_F2_DES_ACTIONS` se enciende al final. Balanzas físicas deshabilitadas.
- Dependencias: instalar y certificar el SQL; RPC de módulos; interfaz o procedimiento para vincular disponibilidad ordinaria (sin vínculo la salida se rechaza); administración de `des_exit_scope`; fuente real acreditada; categoría y lote acreditados.

## Checkpoint local 22/12/2026 — AVZ-INT-01, pantallas de despacho conectadas a los contratos candidatos DES-02A (rama `claude/avz-gui-01-02-20261221`, sin publicar)

- Base: `8e047ff` + candidato de Codex `005e99977b0a0ba1f325ebf5f96625503d995c35` incorporado por merge local `ac4d915` (rama y worktree de Codex sin cambios). Contrato: `docs/AVZ-DES-02A-contrato.md`.
- Bandera nueva `VITE_F2_DES_ACTIONS` (apagada; exige además persistencia de evaluación y maestros T2). Apagada, la pantalla se comporta como antes: cierre local y autorización deshabilitada. **No encender hasta instalar y certificar los contratos.**
- Conectado: choferes T2, cierre definitivo con motivos, fuentes y motivo de exceso en la captura, emisión de ticket con módulo escrito por el operador, identificador del servidor y autorización de salida.
- Las acciones usan la revisión guardada (con cambios sin guardar no se envían). Respuesta incierta: se repite con el mismo `p_request` y `p_expected`. Un rechazo no borra lo escrito ni cierra la sesión.
- Validación: `f2Int01Des` y las pruebas focalizadas del frente en PASS; tipos acotados a `src/f2Live/main.tsx` sin errores; `build:f2-live` correcto. Evidencia: `docs/evidence/avz-int-01/`. Sin SQL, servicios remotos ni datos reales.
- Límites: el motivo de diferencia escrito antes del cierre no sobrevive a una recarga (el contrato lo persiste recién al cerrar). La captura de balanza física no ofrece el formulario de exceso (balanzas apagadas).
- Dependencias: SQL sin instalar ni certificar; no hay RPC para listar módulos de despacho; no hay administración de la habilitación `des_exit_scope`; la disponibilidad de excedentes es solo sintética; categoría y lote no llegan acreditados en el ticket del servidor.
- Para decisión (sin contrato alternativo): (1) el servidor devuelve el correlativo sin ceros (`1`) y DES-02B pedía seis dígitos; se muestra tal como llega. (2) El servidor autoriza la salida aunque queden pesadas sin ticket; la pantalla solo lo lista como condición propuesta.
- Siguiente: certificar e instalar los contratos (autorización aparte) y decidir los dos puntos anteriores.

## Checkpoint local 21/12/2026 — AVZ-RUT-01, reparto móvil con persistencia offline (rama `claude/avz-gui-01-02-20261221`, sin publicar)

Módulo `src/features/driverRepartoT2/mobile/` sobre el modelo QA DRT2-04 (ruta y datos ficticios): vista móvil de ruta y clientes; entrega completa/parcial, devolución, rechazo y recolocación; kg, aves y jabas; motivo; fotografía obligatoria en devolución y rechazo; hora del dispositivo; id único (UUID) por operación; estados pendiente/sincronizando/sincronizado/rechazado. IndexedDB nativo, una base por usuario (el build QA standalone prohíbe `idb` e IndexedDB por auditoría; no se tocó), cola con receptor simulado idempotente (`actor|operationId` + hash), recuperación de «sincronizando» al reabrir, rechazo por operación con reintento explícito, sin credenciales en la cola, sin tolerancias, sin backend ni persistencia remota. No modifica cierre, conciliación, ticket, maestros ni autorización (Codex). Entrada local: `rut01-mobile.html` + `vite.rut01-local.config.ts` (no publicada). Pruebas PASS: `rut01Delivery`, `rut01DeliveryUi`, `rut01Idb` (Edge headless, tres procesos sobre el mismo perfil), regresiones `f2DispatchDocs`, `f2DepartureStatus`, `f2T2Identity`, `f2WeighingFlow`, `f2Operations`, tsc acotado. Evidencia: `docs/evidence/avz-rut-01/`. Contrato mínimo para el servidor y preguntas abiertas: `docs/AVZ-RUT-01-contrato-sincronizacion.md`. Límites: sin acceso real de choferes, sin envío remoto; falta definir dónde registrar la cantidad rechazada, desfase de reloj y política de fotografías. Traspaso a Codex (21/12/2026, sobre `d8a91a8`): el contrato `docs/AVZ-RUT-01-contrato-sincronizacion.md` se completó con esquema exacto, ejemplos accepted/duplicate/rejected, reintentos, dependencias de salida/ruta/chofer, sesión vencida o cambio de usuario y conservación de fotografías; lo no decidido figura como «por decidir», sin tolerancias ni políticas inventadas. `build:f2-live` y el build de `rut01-mobile.html` compilan; pruebas RUT-01 PASS. No se tocaron ramas de Codex ni se implementó backend. Siguiente acción: Codex confirma el contrato y responde las preguntas abiertas (secciones 5, 8, 9, 10 y 11).

## Checkpoint local 21/12/2026 — AVZ-DES-02B, procedencia T2, cierre con chofer, conciliación con motivo e identificador de ticket (rama `claude/avz-gui-01-02-20261221`, sin publicar)

Sobre `a2cdcb6`, conservando GUI-03A/03B y DES-01; contrato leído en `AVZ-PES-MAE-03-integracion.md` (Codex, solo lectura). Procedencia: placa y chofer solo de maestros T2 (`t2Identity.ts`, vehículo `t2:`), sin respaldo de la ruta T1; categoría como código original (sin «VIVO n»); «Ref. origen» no es lote; aves registradas/calculadas/desconocidas (`unitsSource` opcional, hoy no persistido). Cierre: chofer T2 obligatorio solo para el cierre definitivo (`VITE_F2_T2_MASTERS`, adaptador `useT2Drivers` vacío hasta que Codex exponga la lectura de `f2_drivers`; selección en pantalla, `loadClosures` sin cambios). Conciliación: asignado frente a cargado, saldo pendiente (no entregado), motivo obligatorio por diferencia, preparar autorización (simulación) con diferencias justificadas; autorización real deshabilitada. Ticket: sede · módulo · correlativo desde `identifier` (servidor) o provisional rotulado; el frontend no genera definitivos. Sin SQL, permisos, inventario ni servicios remotos; no se tocan contratos de Codex. Pruebas: `f2DispatchDocs`, `f2DepartureStatus`, `f2T2Identity` (nueva), regresiones y build. Evidencia: `docs/evidence/avz-des-02b/`.

## Checkpoint local 21/12/2026 — AVZ-GUI-03B, adaptación funcional del ticket y conciliación en la autorización (rama `claude/avz-gui-01-02-20261221`, sin publicar)

Sobre `2bd8f9d`, conservando GUI-03A y DES-01. Ticket: placa en el encabezado (F2Q-833 es la placa), fila `M1` (módulo de despacho de aves vivas) con el correlativo de seis dígitos **provisional** (de `TKT-fecha-NN`), bloques por categoría de precio y origen con sus productos («VIVO n» solo para enteros ≥ 1; 0 y sin dato quedan como «por confirmar»/«pendiente»); 76 mm e impresión individual intactos. Varios tickets por cliente: casillas por pesada en la lista abierta, «Emitir ticket de X con n pesada(s)», el cliente conserva el resto; una pesada no entra en dos tickets (solo se ofrecen las libres, se revalida al emitir, el lector rechaza duplicados). Autorización de salida (sigue deshabilitada; simulación en pantalla): camión y chofer, pedidos y asignaciones, asignado frente a cargado por asignación, pendientes de conciliación informativos (no bloquean), bloqueos propuestos por confirmar. Sin SQL, permisos, inventario ni servicios remotos; no se tocan los contratos de Codex ni se crean categorías, lotes o capturas propios: solo se leen `priceCategory` del origen y las asignaciones del plan.
Pruebas: `f2DispatchDocs` (ampliada), `f2DepartureStatus` (ampliada), `f2WeighingFlow` y regresiones; tsc acotado y `build:f2-live`. Evidencia: `docs/evidence/avz-gui-03b/`, `docs/evidence/avz-des-01/`.

## Checkpoint local 21/12/2026 — AVZ-DES-01, preparación de la autorización de salida (rama `claude/avz-gui-01-02-20261221`, sin publicar)

Sobre `3bdb181` (ticket adaptado y evidencia conservados). Nueva vista de evaluación «Estado de despacho por camión» (`DepartureStatus.tsx` + modelo puro `departureModel.ts`), junto a «Cierre de carga y devoluciones»: por camión muestra clientes, tickets emitidos, pesadas sin ticket, jabas por pesar y cierre de carga; distingue cierre de lista por cliente, cierre de carga y autorización de salida. «Autorizar salida» está deshabilitada; «Ver simulación» solo aparece activa con las condiciones cumplidas y no guarda nada. La firma de la hoja por camión dice ahora «Pesador (autorización de salida pendiente)». Roles: se propone reutilizar `T2_PESADOR` (autoriza) y `CHOFER` (entregas), ya presentes en el control de acceso candidato; sin roles nuevos. Ocho preguntas para Roberto en `docs/evidence/avz-des-01/README.md`.
Pruebas: `f2DepartureStatus` (nueva), `f2DispatchDocs`, `f2IntegratedOrders`, `f2WeighingFlow`, `f2Operations`, `f2T2Board`; tsc acotado y `build:f2-live` OK. Sin SQL, permisos, inventario ni contratos de Codex; sin publicar.

## Checkpoint local 21/12/2026 — AVZ-GUI-03A, adaptación visual del ticket (rama `claude/avz-gui-01-02-20261221`, sin publicar)

Parte de `cbc0c81`. `TicketSheet` (mismo componente en `src/f2Live/DispatchLists.tsx`) se adapta al formato real: cuadrícula y bordes, encabezado, bloques con «ENVASES n», columnas Ave/Tipo/Cant./P. Salida/Cont. Peso, filas de hora, balanza y mortalidad, FIRMA y resúmenes Envases y Tipo de jaba. Nueva prop opcional `zoneOf` (zona de entrega ya consultada en la app; no se imprime si no está informada). Tara y neto dejan de imprimirse en el ticket pero se conservan en pesadas, listas y hoja por camión. 76 mm, aviso de documento de evaluación y corrección de impresión individual intactos. No se inventó operador, «VENTA», `F2Q-`, `M1`, VIVO ni equivalencias de ave; ver `docs/evidence/avz-gui-03a/README.md`.
Pruebas: `f2DispatchDocs` (ticket: tablas, columnas, filas de control, ENVASES, sin tara/neto ni datos sin confirmar, zona, resumen por ave), `f2IntegratedOrders`, `f2T2Board`, `f2WeighingFlow`, `f2Operations`, `f2EvaluationWorkspace`; tsc acotado y `build:f2-live` OK. Evidencia: `docs/evidence/avz-gui-03a/` (ficticia) y comparación con el formato real solo en la carpeta privada. Sin publicar; sin Supabase, Edge ni SharePoint; sin tocar a Codex. Pendiente: definiciones de Roberto (operador, tipo de documento, numeración, `M1`, VIVO, equivalencias de ave).

## Checkpoint local 21/12/2026 — AVZ-GUI-01 y AVZ-GUI-02 (rama `claude/avz-gui-01-02-20261221`, sin publicar)

Parte de `62f0fb4` (código funcional `deb09d5`); worktree `Aveliza-AVZ-GUI-01-02`. Sin cambios en Supabase, Vercel, SharePoint, permisos, hardware ni inventario, y sin tocar los contratos de asignación, confirmación, capturas ni maestros de Codex. No se fusiona ni se publica.

- **GUI-01, documento por cliente:** `TicketSheet` conserva su formato e impresión de 76 mm y añade el aviso «Documento interno de evaluación · sin validez fiscal · no autoriza la salida», la columna Pedido (referencia del pedido de la asignación) y «Datos pendientes de registrar» con lo que falta (placa, chofer, aves, categoría de precio, origen).
- **GUI-02, hoja por camión:** nuevo `TruckDispatchSheet` (en el panel «Cierre de carga y devoluciones», vista previa antes del cierre y hoja de la carga cerrada después). Clientes en el orden de entrega del tablero, pedido, producto, envase, jabas, aves, bruto, tara y neto con subtotales, resúmenes, total del camión, devoluciones, datos pendientes y firmas (la autorización de salida del Supervisor Logístico queda como pendiente). Impresión de ancho completo.
- **Reutilizado:** `TicketSheet`/`DispatchLists`, `LoadClosurePanel` y sus registros (`loadClosures`, `returns`), `detail` de la ruta T1, flota compartida (`useFleetVehicles`) y el mecanismo de impresión `data-f2-print`. `WarehouseT2DispatchSheet` es una malla QA de redistribución por proveedor M/H y no sirve como hoja imprimible; no se tocó. Nada se persiste: los documentos se derivan de lo guardado.
- **Vehículo y chofer:** forma `VehicleInfo {plate, driver, vehicleId}` en `dispatchDocs.ts`; hoy la placa sale de la flota compartida o de la ruta T1 y el chofer de la ruta. Los maestros T2 solo tienen que rellenar `vehicle(trailer)` de `TruckSheetContext`.
- **Pruebas (21/12):** `tsc` acotado sin errores; `f2DispatchDocs.qa.mjs` (nuevo), `f2Operations`, `f2WeighingFlow`, `f2LiveWeighingLists` y `f2InventoryBalance` conformes. Evidencia visual con datos ficticios en `docs/evidence/avz-gui-01-02/`.
- **Límites:** no se validó con datos reales de una jornada con pesadas (la 01/12 no tiene); no hay compilación ni publicación; la hoja no muestra anuladas porque el panel recibe solo las pesadas válidas; si se abren a la vez un ticket y una hoja, imprimir saca ambos.
- **Impresión (22/12):** `printDocument(clave)` marca solo la copia elegida (`data-f2-printing`) y la desmarca en `afterprint`; ticket y hoja abiertos a la vez ya no salen juntos (probado en `f2DispatchDocs.qa.mjs`).
- **Confirmado por Roberto (21/12):** tickets con pesos y productos, por cliente, varios por cliente; el pesador autoriza la salida; el chofer de reparto T2 registra entregas y devoluciones; las guías de remisión de ejemplo son de recepción. Preguntas abiertas para la reunión en `docs/evidence/avz-gui-01-02/README.md`. Formato real recibido y comparado con `TicketSheet` (sección al final de ese README; la imagen se guarda fuera del repositorio por contener datos reales): faltan operador, tipo de documento, código `F2Q-n`, `M1`/número de seis dígitos y los bloques «VIVO n»; sobran tara, neto, camión y chofer; presentación distinta. Sin cambios de código por esto hasta la reunión.
- **Pendiente de integración:** adaptador al contrato de Pesadas (PES-02C) y a los maestros de camión y chofer (MAE-01A) cuando Codex los cierre; definiciones funcionales de Roberto antes de G3 y G4 (campos, numeración, quién autoriza la salida).
## AVZ-DES-02A — disponibilidad sintética

El criterio funcional exige recepción T2 acreditada y descuento de reservas/consumos. El candidato de diferencias queda cerrado sin puente; el candidato opcional `20261222160000` reutiliza buckets y recepciones T2 exclusivamente `SYNTHETIC_QA` y reserva bajo bloqueo por fuente. Pasaron pruebas de saldo, origen vinculado/alternativo, rechazo de productivo, anulación y carrera de dos actores. Véase el [contrato actualizado](AVZ-DES-02A-contrato.md). Pendientes: fuente productiva y homologación validadas, configuración, conexión UI/RPC con Claude, pruebas integradas y categoría histórica. No se activó inventario ni se modificaron servicios remotos.


## AVZ-DES-02A.3 — servidor local, integración pendiente

Ver [contrato de RPC, orden y límites](AVZ-DES-02A-contrato.md). Candidatos locales de emisión idempotente de ticket y autorización separada de salida con alcance individual vacío por defecto. PostgreSQL 17 sintético: emisión, rechazo de duplicados, confirmación previa, idempotencia, faltante, recarga, revocación concurrente y barreras de rollback aprobados. El parser conserva eventos e identidad histórica; el origen mantiene su límite y la pantalla de Claude 1ad99d1 aún no consume los RPC ni el motivo de exceso. No instalar: falta conectar cliente, resolver disponibilidad excedente acreditada y categoría histórica, y acordar configuración de módulo y pesador.


## AVZ-DES-02A.2 — candidato servidor parcial

`20261222140000_f2_des_differences.sql` permite solo capturas cuyo exceso de asignación tenga `excessReason` en cada captura nueva que lo cause; no cambia límites comerciales ni retira el tope de origen. Si se informa `units`, exige `unitsSource` `registered`, `calculated` o `unknown`; capturas anteriores permanecen válidas. Sobrecarga de cierre `f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb)` recibe motivos por `assignmentId` y conserva `assigned`, `loaded`, `difference`, `pending`, `reason` en cada línea; la forma de cinco argumentos sigue requiriendo cantidades iguales. SQL sintético: exceso, motivo ausente, procedencia, faltante y recarga aprobados; rollback rechaza historia con esos datos. Limitaciones: origen vinculado conserva su tope anterior y no puede superar la disponibilidad no acreditada; el cliente `SalesWorkspace` aún impide exceso y rechaza recarga con exceso, y Claude debe integrar el contrato. No está certificado de extremo a extremo ni listo para instalación.


## AVZ-DES-02A.1 — candidato local

Servidor: `f2_eval_t2_drivers(p_day date) -> jsonb[]` devuelve `{id,name}` de choferes T2 activos y disponibles en la sede del actor autorizado. `f2_eval_close_load(p_day date,p_expected bigint,p_request uuid,p_truck text,p_driver uuid) -> jsonb` cierra una carga confirmada de evaluación con chofer/vehículo T2 vigentes en sede; devuelve revisión, `closure.association` histórica y `replayed`. Request idéntico se reejecuta de forma idempotente, cambios de argumentos fallan; nuevos cierres directos por `f2_eval_session_save` se rechazan. La asociación se guarda en la carga, no en la confirmación. La versión 02A.1 exige cantidades iguales y al menos una captura: faltantes/excesos justificados se implementan en 02A.2. No emite ticket ni autoriza salida. PostgreSQL 17 sintético: pruebas de alcance, rechazo, recarga histórica, reintento, carrera de cierres y revocación de chofer aprobadas. Candidato y reversión locales, no instalados remotamente.


## AVZ-DES-02A — avance parcial local

Ver [contrato parcial y pendientes](AVZ-DES-02A-contrato.md). Se preparó una proyección pura de diferencias y asociación de chofer en borrador, y una primitiva SQL privada WIP de identificadores de ticket con pruebas concurrentes sintéticas. No hay cierre transaccional, autorización de salida, API pública, integración visual ni validación de chofer en servidor. Los límites actuales siguen rechazando excesos. No instalar el candidato WIP; coordinar el contrato visual con Claude y completar las protecciones descritas antes de su uso.


## AVZ-PES-MAE-03 — preparación local

Preparación sobre 80ebab5 en `codex/avz-pes-01`: ver [contrato, compatibilidad, orden de instalación, reversión y QA](AVZ-PES-MAE-03-integracion.md). La categoría y el lote no están garantizados históricamente; el ticket actual puede confundir chofer/placa T1 con reparto T2. MAE cambia el lookup de vehículos de T2-11 y puede rechazar nuevas referencias T1 del frontend publicado. Su rollback se bloquea si hay maestros o referencias T2 en sesión, historia o recibos. No se modificó código, SQL ni servicios; no se fijó el chofer. Pendientes: coordinar con Claude las fuentes y el contrato de ticket, decidir chofer y acordar ventana/QA autorizado.


## AVZ-PES-MAE-02 — cierre local de conciliación (21/12/2026)

En el worktree Aveliza-AVZ-PES-01, rama codex/avz-pes-01, sobre 38d580e: la prueba integrada cubre preventa, asignación sin tipo, exclusión mientras confirma, reconocimiento persistido, selección de JA y tara, captura y recarga. El panel físico permite seleccionar el envase real y usa la tara del catálogo; pruebas con proveedor sintético, sin conectar hardware. Se ejercitaron F2_SITE_RETRY, 55P03 y 40P01 en maestros. La regresión de pesaje se adaptó a confirmación persistida. f2T2Board terminó correctamente al ejecutarse aislada y en el lote; no se reprodujo la detención anterior.

Pruebas locales: f2IntegratedOrders, f2T2Board, f2T2Masters, f2PhysicalCrate, f2WeighingFlow, confirmedWeighingQueue y compilaciones build y build:f2-live aprobadas. La persistencia en estas pruebas es sintética; SQL previo sin modificar ni recertificar. Antes de integrar operativamente: coordinar con Claude, revisar instalación y reversión de candidatos PES/MAE y validar roles, jornada y flujo físico en el entorno autorizado. La definición del chofer sigue pendiente; no se fija en el snapshot. Sin instalación, fusión, publicación, datos reales ni cambios remotos.


## Checkpoint 21/12/2026 — AVZ-T2-12/13/14 publicado y con QA autenticado (`eca2964`)

**Publicado (autorizado):** frontend `eca2964cd91f252abf079493dc146cc2f57eaff1` en https://avelizafase2.vercel.app, despliegue `dpl_DnfeCCkp3wJB4uqog5VDi8DHbtij` (compilado con los mismos seis indicadores VITE que `deb09d5`; `VITE_F2_TRUCK_CONFIRM` sin definir, apagado). Paquete `F2-LIVE-VERCEL/publicacion-lectura-eca2964-20261221` (manifiesto en `dist/f2-live-eca2964-connected`; incluye `favicon.svg`, que el empaquetado anterior no copiaba). Verificación pública archivo por archivo contra el manifiesto: HTML, favicon (`image/svg+xml`), 4 activos y CSP conformes; `.env`, `.git/config` y `MANIFEST.json` no accesibles. **Reversión:** `dpl_9acgYtfMUmUTCJqpBvUrRKWCRcgm` (`deb09d5`). Sin cambios en SQL, Edge, SharePoint, permisos, hardware ni inventario; `f2-order-limits` sigue en v2.

**QA autenticado (una única carga natural, jornada 01/12/2026, usuario de QA):**
1. Tiempos: pedidos ~161 s (266 completos, 4 no verificados); densidades ~37 s (una sola llamada a `f2-order-limits`, 200, sin reintentos). Total ~198 s.
2. Llamadas: `p07-verified-order-read` desde el navegador 268 (200) + 4 (409); servidor a servidor 109 (200); `f2-order-limits` 1 en la carga (antes ~205) y 5 más durante la asignación, ajuste, retiro y guardado. Total p07 ≈ 381 (antes ≈ 530, −28%). Medido en los logs de Supabase.
3. 503: ninguno en esta carga (ni navegador ni servidor), por lo que la recuperación por reintento no se ejerció en producción; queda cubierta por `f2PurchaseDensities`.
4. Los cuatro pedidos no verificables: 4 respuestas 409 una sola vez, sin reintento; la carga cerró «266 completos · 4 no verificados».
5. Favicon: `link rel=icon` → `/favicon.svg` servido con 200 y sin bloqueo de la CSP.
6. Asignación sin tipo de jaba: pedido 132313 asignado a Ficticio 4 sin elegir tipo (9 jabas).
7. Preventa: ese pedido estaba en «Pre-venta»; la jornada tiene 17 confirmados y 249 en preventa o pendientes, todos asignables, con su estado mostrado como referencia.
8. Anulados/cancelados: no hay ninguno en la jornada; limitación registrada, no se modificó ningún dato de origen. Cubierto por `f2CommercialStatus` y `f2T2Board`.
9. Edición, retiro y persistencia: ajuste M 4→2 (9→7 jabas), guardado aceptado (revisión 38), retiro y nuevo guardado (revisión 40). Historial conservado; las asignaciones previas de Ficticio 1 (115 jabas) y Ficticio 2 (105) no se tocaron. Solo se usó Ficticio 4.
10. Controles: tecleo de 6 machos con saldo 4 queda en 4; capacidad 5 con 7 jabas muestra «Excede la capacidad… exceso 2» (capacidad restaurada a 90); 47 líneas sin equivalencia siguen bloqueadas («Varias densidades de compra: no se elige ninguna», «UND sin equivalencia»).

**Pendiente de revisión (no modificado):** `src/f2Live/proposedSexedEvaluation.ts` aún exige `sales_status==='Confirmado'`; difiere del criterio actual de asignación pero no pertenece a este flujo.
**No integrado:** incrementos de Codex ni GUI-01/02.

## Checkpoint local 21/12/2026 — AVZ-T2-12, lectura única de densidades y favicon (rama `claude/avz-t2-12-densities-20261221`, sin publicar)

### Candidato único AVZ-T2-12 / T2-13 / T2-14 (21/12/2026, sin publicar)

- **T2-12 (cierre):** enlace discreto «Reintentar consultas fallidas» (`data-density-retry`) cuando quedan pedidos con densidad fallida; reutiliza `retryFailed()` y solo vuelve a consultar los fallidos, sin recargar pedidos.
- **T2-13, tipo de jaba opcional:** se retiraron las dos guardas de `T2AssignmentBoard` que exigían elegir tipo de jaba antes de asignar (zona, pedido completo, cantidad parcial). El selector queda como referencia opcional («Sin definir»). No se inventa tipo ni tara: el plan guarda `crate:''`, y en Pesadas se exige elegir el envase al pesar («El tipo de jaba no tiene tara registrada»). Se mantienen cantidades, saldos, conversiones y capacidad. **Dependencia SQL: ninguna.** Revisión de solo lectura de `f2_eval_session_save`, `f2_eval_truck_status` y los validadores `f2_eval_private`: ninguno referencia el tipo de jaba del plan (solo `crates` y `tarePerCrate` de las capturas).
- **T2-14 (sustituye la definición anterior): el estado Confirmado ya no es requisito.** Nuevo `src/f2Live/commercialStatus.ts`: se asigna todo pedido salvo anulado o cancelado; preventa, pendiente y otros estados se asignan y el estado original (`Estado_venta`) se muestra como referencia. Reemplaza `confirmed()` en `SalesWorkspace` (asignación, validación del lote, balance). No se modifican estados ni cantidades en SharePoint; sin confirmación masiva. Es independiente de la verificación técnica p07 y de la confirmación del camión.
- **Servidor (solo lectura):** ningún SQL de f2_eval filtra por estado comercial; `p07_sales_candidates_read` solo lo devuelve como dato. **Sin dependencia SQL/Edge para esta regla.** Pendiente de decisión (no tocado): `proposedSexedEvaluation.ts` aún exige `Confirmado`; no está en el flujo de asignación T2, solo en su QA propio.
- **Pruebas (PASS):** `f2CommercialStatus` (nueva), `f2PurchaseDensities`, `f2T2Board` (sin tipo de jaba, preventa, pendiente, anulado), `f2IntegratedOrders`, `f2SelectiveOrderTransport`, `f2LoaderThrottle`, `f2TrailerSync`, `f2WeighingFlow`, `f2Operations`, `f2DaySupply`, `f2LiveContinuity`, `f2EvaluationPersistence`, `f2EvaluationWorkspace`, `f2InventoryBalance`, `f2LiveWeighingLists`; tsc acotado sin errores; `npm run build:f2-live` OK. `VITE_F2_TRUCK_CONFIRM` sigue apagado. Sin cambios en Supabase, Edge, SharePoint, permisos ni hardware.

Parte de `62f0fb4`. Sin cambios en funciones Edge, SQL, permisos, SharePoint ni en los contratos de Codex; sin cargas contra servicios reales. Origen del diagnóstico: logs del 21/12 (p07 v18 recibía ≈530 lecturas por carga, la mitad desde `f2-order-limits`, lanzada por cada pedido recibido).

- **`usePurchaseDensities`** consulta una vez, cuando termina la carga de pedidos (`ordersBusy` en falso), y solo los pedidos aún no resueltos; un pedido tardío pide únicamente el nuevo. No hay solicitudes solapadas por jornada y pedido.
- **`purchaseDensityLoader.ts`** (nuevo, sin React ni Supabase): lotes de 40, lee `failed` de `f2-order-limits` y reintenta una sola vez solo esos pedidos; espera `Retry-After` si llega (no insiste si pide más de 60 s) y 3 s si no. Los resueltos se aplican sin esperar el reintento de los demás.
- **Estados por línea** (`status(orderId, línea)`): válida, ambigua, no disponible en origen, pendiente y fallida. Un fallo temporal no se toma por ausencia de densidad: la línea sigue sin `purchase_densities` y, por tanto, bloqueada. `retryFailed()` repite solo los fallidos (acción explícita; aún sin botón).
- **Jornada:** el estado lleva la jornada y su generación; una respuesta tardía de otra jornada no se aplica ni se lee.
- **Favicon:** `favicon.svg` se emite desde `vite.f2-live.config.ts` (el build usa `publicDir:false`) y se enlaza en `f2-live.html`; archivo del mismo origen, compatible con `default-src 'self'`.
- **Pruebas:** `f2PurchaseDensities.qa.mjs` (nueva) y las regresiones `f2SelectiveOrderTransport`, `f2LoaderThrottle`, `f2TrailerSync`, `f2WeighingFlow`, `f2Operations`, `f2DaySupply` y `f2LiveContinuity` conformes; `tsc` acotado sin errores; `npm run build:f2-live` correcto con `favicon.svg` en `dist/f2-live`.
- **Reducción estimada por carga de la jornada 01/12:** `f2-order-limits` de ≈205 a ≈3 invocaciones; lecturas servidor a servidor a p07 de ≈265 a ≈116 (−56 %); total a p07 de ≈530 a ≈385 (−27 %). Estimación desde los logs; falta medirla en una carga real tras publicar.
- **Pendiente:** publicación (autorización aparte), medición real y, si se quiere, un botón o aviso visible para `retryFailed` y para el estado «fallida».

## Checkpoint 18/12/2026, grilla y asignación T2 (Lima) — estado vigente

- **Estado:** implementado y validado con datos sintéticos en la rama `codex/f56a4-operational-boundary-20261212`. **No publicado**: producción de evaluación sigue en `8589575` con la función v18 (sección siguiente).
- **Grilla:** celular en la última columna, encabezados compactos y pedidos sin zona logística al final como «pendiente de clasificación». Se conserva `f2-delivery-zones-read` sin cambios.
- **Unidades:** gallina Doble 6 y Roja 10 und/jaba, pavo 2; el saldo se lleva en unidades de origen. Pavo impar, KG, pollo en UND y gallina sin tipo o con M/H quedan visibles con cantidad, unidad y motivo, y **no son asignables** (antes se podían digitar jabas a mano).
- **Tablero:** cuatro columnas, parcial con teclado táctil, traslado y orden de entregas, cuatro camiones ficticios de evaluación. Cada cambio se guarda en la persistencia de evaluación existente.
- **Capacidad (provisional, pendiente de validación con Roberto):** se alerta el exceso y se bloquea la confirmación del camión mientras exista.
- **Confirmación por camión: no certificada.** Está detrás de `VITE_F2_TRUCK_CONFIRM` (apagado). Falta comprobar en el servidor que no se modifiquen asignaciones confirmadas ni se superen saldos entre operadores concurrentes, y cómo trata el campo nuevo `units`, los eventos de confirmación y las gallinas repartidas (7+5 unidades ocupan 3 jabas, no 2). No publicar antes.
- **Líneas UND (jornada 01/12, medición previa):** 85 con M/H (2 970 und: M 2 018, H 952), todas de REDONDOS, SANTA ELENA y ROCIO, ninguna del proveedor GALLINA; 142 sin M/H (1 589 und). El reparto por producto **no se capturó** y no se repitió la carga; el resumen «Líneas sin equivalencia» del tablero lo muestra por producto en la próxima carga.
- **Validación:** 14 pruebas `f2*` afectadas y revisión de tipos del frente `f2Live` en verde; tablero revisado en navegador a 1280 y 1024 px con datos sintéticos. No se ejecutó CI remota, `tsc` completo (sin memoria local) ni prueba autenticada. `f2LiveSession.qa.mjs` espera una etiqueta de menú que `LiveApp` ya no usa; `LiveApp` no se modificó.
- **Control Rod:** dos operaciones rechazadas y no ejecutadas por otra vía: un borrado de temporales y una lectura de la definición del dominio de esquema.
- **Revisión SQL (permiso temporal del operador, sin instalar):** con el SQL actual, el servidor rechazaría el pavo en UND y las gallinas repartidas que excedan el redondeo único, y nada impide que dos operadores con sesiones individuales asignen el mismo pedido o cambien un camión confirmado.
- **Candidato `20261218100000_f2_evaluation_truck_confirmation` (con reversión):** saldo en unidades de origen; camión confirmado sin cambios de asignaciones ni de orden; saldo confirmado entre operadores serializado por jornada; capacidad registrada en la sesión. Requiere `20261216250000` y `20261217200000` (su instalación no se verificó en la base). Probado en PostgreSQL 18 local sintético (prueba, carrera de dos operadores, reversión y prueba de límites previa); la CI usa 17 y no se ha ejecutado.
- **Antes de activar la confirmación:** (1) instalar el candidato, con autorización; (2) `f2-order-limits` no envía el proveedor, así que gallina o pavo identificados solo por proveedor no se convierten en servidor (cambio de función, no autorizado); (3) la pantalla marca el camión como confirmado antes de la respuesta: debe revertirlo si el servidor rechaza y explicar los códigos `EVAL_TRUCK_*`, `EVAL_CONFIRM_BALANCE` y `EVAL_ORDER_UNITS`; (4) decidir qué rol puede confirmar; las capacidades por defecto de los camiones ficticios no se validan en servidor.
- **Siguiente:** punto (3) en la aplicación; sin instalar migraciones, tocar funciones Edge ni ampliar concesiones sin autorización. Pesadas completas sin iniciar.

### Actualización 18/12: T2-04 a T2-07 (prevalece sobre los puntos anteriores)

- **T2-04, confirmación en pantalla: aplicada** (indicador apagado): «Confirmando» hasta la respuesta, sin solicitudes duplicadas, rechazo con motivo y asignaciones editables, y consulta del recibo ante respuesta incierta. Exige persistencia de evaluación. Probada en JSDOM con servidor sintético; sin revisión visual ni prueba autenticada. Si la sesión falla antes de enviar, se informa y no queda pendiente; el registro aceptado conserva su posición en el historial y el camión no admite ediciones mientras se confirma (estas dos últimas sin prueba específica).
- **T2-05:** `f2-order-limits` envía el proveedor (código preparado, **sin desplegar**). La función instalada en base (`20261216230000`) ignora ese campo, así que solo tiene efecto junto con el candidato. El candidato ahora rechaza jabas en líneas sin equivalencia (antes tomaba p. ej. KG como jabas). Diferencia menor conocida: la pantalla exige la unidad `JABAS`; el SQL admite también `JABA`.
- **T2-06, instalado (lectura administrativa 18/12):** `20261216250000` y `20261217200000` **instalados**; las definiciones coinciden exactamente con el repositorio al descontar líneas de comentario (`require_scope` incluye el reemplazo de `20261216260000`). `20261218100000` **no instalado**.
- **Control de saldos (revisión del candidato):** atómico dentro del guardado; suma las sesiones de todos los operadores de la jornada por pedido y línea; bloqueo por jornada, no entre jornadas. Límites: los nombres de camión son por sesión (dos operadores pueden confirmar cada uno su «Ficticio 1» con pedidos distintos), la capacidad no se suma entre sesiones y no hay restricción de rol.
- **Permisos reutilizables:** `actor_scope` (2 vigentes), `day_members` nivel operador (1), `supervisor_scope` (0 vigentes). No se creó ninguno.
- **Instalación propuesta (cada paso con autorización):** 1) ejecutar `20261218100000` completo en una transacción; 2) desplegar `f2-order-limits`; 3) publicar el cliente con T2-04; 4) activar `VITE_F2_TRUCK_CONFIRM` tras prueba autenticada. **Reversión:** orden inverso; apagar el indicador, volver a las versiones anteriores de cliente y función, y ejecutar el `.rollback.sql`.
- **Pruebas:** local PostgreSQL 18 (confirmación, carrera, reversión y límites previos) en verde con el candidato corregido; `f2OrderLimits` y `f2LiveSession` en verde. El fallo de `f2LiveSession` era solo una etiqueta de menú obsoleta. Con T2-04, las pruebas `f2*` afectadas y la revisión de tipos del frente pasan. **CI integrada con PostgreSQL 17 en verde sobre `367dac8`** ([ejecución 50370368468](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/50370368468), cuatro trabajos, incluida confirmación y carrera entre operadores). La primera (50369664933, `d530b29`) falló solo porque la prueba nueva ordenaba los casos según el idioma de la base. Rama subida; no se instaló, desplegó, activó ni publicó nada. **Siguiente:** autorización para instalar `20261218100000`.
- **Preguntas para Roberto:** quién puede confirmar; si la capacidad excedida bloquea; identidad de un camión entre operadores y capacidades reales; pavo en número impar; líneas sin equivalencia y UND de pollo; si las gallinas repartidas pueden ocupar una jaba más.

### AVZ-T2-11: instalación detenida en el SQL; corrección del control en unidades (estado vigente)

**Ejecutado (autorizado):** `f2-order-limits` **v2** desplegada el 18/12 (contenido de `ee35053`; `ezbr_sha256` `dc594f836ca968cdb3d76f3ffd1b8edb791f3d2de536b194458ab58c271b1a28`; `verify_jwt` activo). Compatible con el SQL vigente, que ignora el proveedor. Comprobado sin credenciales: preflight 204 y 401 sin sesión; falta la prueba autenticada. Reversión: redesplegar el contenido de `8589575` (v1).

**No ejecutado:** la ejecución del SQL fue rechazada y la base sigue igual (sin columna ni funciones nuevas; sesión sin cambios). Web sin publicar (`8589575`), confirmación apagada.

**Certificado:** `7f1d752`, CI 50392031502, cuatro trabajos conformes. `ee35053` queda como checkpoint anterior. SQL definitivo pendiente de autorización: `supabase/candidates/20261218100000_f2_evaluation_truck_confirmation.sql` en `7f1d752`.

**Ajustes previos a instalar (18/12, sustituyen al SQL de `7f1d752`):** editar una asignación mantiene `units`, jabas y desglose (en líneas pedidas por sexo, cambiar M/H cambia las jabas; en líneas sin sexo es solo una anotación). Las densidades se consultan por identificador de pedido: la base las guarda al registrar las referencias con el proveedor del pedido verificado (`order_limits.densities`); la pantalla ya no envía proveedor y la consulta depende de `VITE_F2_ORDER_LIMITS`, no de la confirmación. `f2-order-limits` v2 sin cambios. **Límite de pruebas:** la edición y el modelo tienen pruebas; la cadena pantalla → Edge → densidades se comprueba en el QA autenticado.

**Certificado definitivo:** `deb09d5`, CI 50394358565, cuatro trabajos conformes. SQL pendiente de aprobación: `supabase/candidates/20261218100000_f2_evaluation_truck_confirmation.sql` en `deb09d5`. Instalar y publicar en una misma ventana sin usuarios operando.

#### Retomar aquí: AVZ-T2-11 INSTALADO, PUBLICADO Y CON QA AUTENTICADO CERRADO el 21/12 (listo para revisión de Roberto)

**Cierre del QA (21/12, `deb09d5`, jornada 01/12/2026):** tras iniciar sesión de nuevo, la app recuperó desde Supabase la revisión 14 (pedido 132286 a Ficticio 1, M 8 · H 3 = 11 jabas, capacidad 11/160, historial Creación → Ajuste coherente). Se quitó solo esa asignación con «Quitar»: revisión 15, 0 planes, historial con «Retiro»; tras recargar y volver a iniciar sesión se recupera la revisión 15 sin asignaciones y con todos los camiones en 0. Sin confirmaciones ni capturas. La sesión queda sin planes (solo conserva el historial de la prueba). `VITE_F2_TRUCK_CONFIRM` apagado; `f2-order-limits` v2; sin nuevos despliegues. **Pendiente de validación funcional:** una jornada con líneas de unidades asignables (la del 01/12 no tiene ninguna, por densidades múltiples o pedidos no confirmados); mientras tanto rige la evidencia de CI y `tests/f56a1/f2_truck_confirmation.sql`. No se crearon datos artificiales ni se modificaron pedidos. Los cambios de Codex (`codex/avz-pes-01`) y los maestros independientes de camiones y conductores (AVZ-MAE-01) siguen sin integrar.

**Resultado intermedio del QA (superado por el cierre de arriba):**

**QA autenticado (21/12, cuenta de evaluación, jornada 01/12/2026, build `deb09d5`):** carga de 270 pedidos autorizados (266 completos, 4 no verificados, 0 errores; lenta, unos 5 minutos); las líneas de unidades con varias densidades de compra (7/9, 8/9) aparecen «no asignable» y los pedidos no confirmados no se asignan; asignación parcial de pollo REDONDOS (pedido 132286, línea 211367) a «Ficticio 1» con M 10 · H 3 = 13 jabas; ajuste posterior a M 8 · H 3 = 11 jabas, con historial «Creación» y «Ajuste», capacidad 11/160 y detalle coherentes; la sesión del servidor pasó a la revisión 14 con ese plan y 2 cambios de historial (se guarda sola), sin confirmaciones ni capturas. **No cubierto:** una línea de unidades asignable (ninguna lo era en esa jornada; el control de unidades en servidor se prueba en CI y `tests/f56a1/f2_truck_confirmation.sql`); recuperación tras recarga (la recarga cierra la sesión del navegador). **Residuo de QA:** la sesión conserva ese plan de evaluación; se quita desde la pantalla con «Quitar».

#### Estado previo: instalado y publicado el 21/12; el QA se hizo después (ver arriba)

**Ejecutado el 21/12 (autorizado):** SQL de `deb09d5` (SHA-256 `5c107a28…ddf9aa`) instalado sin líneas de comentario, en una transacción sin error. Verificado: las 14 funciones coinciden con el archivo (las cuatro con comentarios internos, contra la versión sin ellos), columnas `divisor` y `densities`, disparador `f2_eval_z_truck_confirmation`, propietarios y permisos según el candidato, instalador con `set` e `inherit` falsos, sin `create` en `public`, sesión de evaluación en revisión 12 con la misma huella. Frontend de `deb09d5` publicado: `dpl_9acgYtfMUmUTCJqpBvUrRKWCRcgm` (alias `avelizafase2.vercel.app`), verificado contra el manifiesto, `VITE_F2_TRUCK_CONFIRM` apagado. `f2-order-limits` v2 sin cambios. **Versión anterior para recuperar:** `dpl_3prJjyMX7eJfUdkNRkUPGe6UKJnk` (`8589575`) más la reversión SQL.

**Histórico de la preparación (ya ejecutada):**

**Huellas SHA-256 (copia local):** candidato `5c107a288867a4f882a3e0c70bbde8ead374840a217bc7eb7141be001cddf9aa`; reversión `dbbf31b755fb71f373c441d8922960ff827ff70d6809929a29d6095df14b8bcb`.

**Compilación lista:** `dist/f2-live-deb09d5-connected` (manifest `873ff60`, que solo difiere de `deb09d5` en este documento), auditoría conforme, sin `VITE_F2_TRUCK_CONFIRM`. Carpeta `../F2-LIVE-VERCEL/publicacion-lectura-deb09d5-20261218` lista. No recompilar.

**Versión anterior:** `8589575`, despliegue `dpl_3prJjyMX7eJfUdkNRkUPGe6UKJnk`, carpeta `publicacion-lectura-8589575-20261218`.

**Secuencia (una ventana sin usuarios):**
1. Verificar: sin columnas `divisor`/`densities` ni funciones nuevas; md5 de registro `8b181f0df7f905946bbec2b87e933c78` y de control `0bddf15209f842247d9b16639e002372`; sesiones sin actividad reciente.
2. Ejecutar el candidato sin líneas de comentario (el `t2-install.sql` temporal anterior está obsoleto).
3. Verificar: dos columnas, disparador `f2_eval_z_truck_confirmation`, propietarios y permisos según el candidato, membresías del instalador con `set` e `inherit` falsos, sin `create` en `public`, sesiones sin cambios.
4. Desde la carpeta de publicación: `npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects`; luego, desde `F2-LIVE-VERCEL`, `node verificar-publicacion-deb09d5.mjs`.
5. QA autenticado (el usuario inicia sesión): grilla, tablero, conversiones, edición, capacidad, persistencia, líneas no asignables, densidades de pollo (cadena pantalla → `f2-order-limits`). Sin confirmar camiones, inventario, SharePoint ni pesadas.

**Recuperación:** si falla el SQL, la transacción no deja cambios; comprobarlo. Si falla la publicación, reintentarla en la ventana; si no es posible, ejecutar la reversión SQL (la web `8589575` no envía `units`). Si falla el QA, volver a `dpl_3prJjyMX7eJfUdkNRkUPGe6UKJnk` **y** ejecutar la reversión SQL. `f2-order-limits` v2 se conserva en todos los casos.

**Antes de instalar:** las funciones instaladas coinciden con `20261216230000` (registro) y `20261217200000` sin comentarios (control), de modo que la reversión restaura el mismo comportamiento.

**Defectos de `ee35053` reproducidos y corregidos:** 1) una asignación sin `units` desactivaba el control en unidades de toda la línea; 2) al confirmar, mezclar asignaciones con y sin `units` ignoraba lo declarado; 3) `f2_eval_line_densities` no comprobaba pedidos. **El SQL de `ee35053` no debe instalarse.**

- Toda asignación nueva o modificada de una línea con equivalencia declara `units` (`EVAL_ORDER_UNITS`); las guardadas antes cuentan como jabas llenas; el saldo se controla siempre en unidades, también al confirmar.
- Densidades: solo por pedidos autorizados (`p07_verified_order_scope_v1`). **Límite:** el proveedor lo envía la pantalla; la base no guarda el proveedor de cada pedido.
- Vehículos: conforme (operador o supervisor de la jornada y sede; identificador, placa y capacidad; el maestro no tiene sede).

**Al instalar:** la web publicada (`8589575`) no envía `units`; sus asignaciones de gallina se rechazarán hasta publicar la nueva. Instalar SQL y publicar seguidos. **Revisar en QA:** editar jabas o anotar macho/hembra en una gallina pedida en cantidad general (el servidor puede rechazarlo).

### AVZ-T2-10: preinstalación y homologación de pollo (corrige densidad, compatibilidad y secuencia de AVZ-T2-09; ver AVZ-T2-11)

No autorizada la instalación, el despliegue ni la activación. Nada remoto modificado; solo consultas de lectura.

**Certificado: `ee35053`.** CI con PostgreSQL 17 en verde, cuatro trabajos ([ejecución 50387374493](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/50387374493)). Sin prueba autenticada.

**Equivalencia verificada** (modelo Power BI `COMPRAS_PEDIDOS_V02`): pedidos y compras se separan en las mismas clases M, H, D, R, P, G, N. En pedidos, M y H salen de cantidad macho y hembra, y D y R del ave `DOBLE` y `ROJA`; en compras, de `TIPO_PRODUCTO`. La presentación (vivo, cerrado, destripado) es otra dimensión y no interviene. No hay identificadores comunes y no se encontraron reglas de Power Apps exportadas. El proveedor se relaciona por nombre.

**Cambio preparado:** 1) ave `Roja`/`Doble` es gallina (10/6) aunque ningún campo diga «gallina»; 2) pollo (ave `POLLO`): densidad de las compras de la jornada del proveedor por sexo pedido (`Pollo Macho`/`Pollo Hembra`, sin Brasa); sin compra de un sexo pedido, sin sexo o con varias densidades, la línea sigue visible sin asignarse.

**Cobertura sobre 19.313 líneas en UND que no se reconocían como gallina ni pavo** (réplica de 2025):

| Grupo | Líneas | Resultado |
| --- | ---: | --- |
| Ave Roja o Doble, solo cantidad general | 4.356 | Resueltas (10 o 6) |
| Ave Roja o Doble con macho/hembra o sin cantidad | 62 | Revisión |
| Pollo con un solo sexo | 2.877 | Candidatas; depende de la compra del día |
| Pollo con ambos sexos | 1.707 | Casi siempre ambiguas: en compras, solo 9 de 218 proveedor-día con ambos sexos tienen la misma densidad |
| Pollo sin sexo o sin cantidad | 233 | Ambiguas |
| Sin ave (solo 6 con proveedor) | 10.078 | No resolubles |

La cobertura real de pollo **no es medible** con estos datos: la réplica de pedidos no tiene fecha de entrega y las compras empiezan el 23/09/2026. Se mide en el QA con pedidos vigentes. Resolver las líneas con ambos sexos exige una densidad por sexo (tabla, control SQL y pantalla): pendiente de decisión.

**Preinstalación**
- Dependencias presentes (ver AVZ-T2-09). Sesiones: 1, sin asignaciones, confirmaciones ni capturas; los controles solo evalúan cambios nuevos. Las referencias de pedido vigentes (máximo 10 minutos) quedan sin divisor hasta renovarse.
- Permisos: vehículos solo operador o supervisor de la jornada y sede. Ocupación y densidades: cualquier usuario con acceso a la jornada, sin límite por ruta NET09; las compras no tienen sede. Limitarlas a quien confirma ocultaría la conversión a quien hoy puede preparar borradores. Anónimos y servicio, sin acceso; ningún `SELECT` nuevo.
- Compatibilidad: función nueva con SQL actual, inocua (ignora el proveedor). SQL nuevo con función actual, rechaza de más en gallina y pavo registrados como proveedor. Aplicación nueva con indicador apagado y SQL actual: no llama consultas nuevas; **el pavo en UND con macho/hembra se vería asignable y el servidor lo rechaza** hasta instalar el SQL.
- **Secuencia:** 1) Edge `f2-order-limits`; 2) SQL como `postgres`, sin usuarios operando; 3) aplicación con indicador apagado; 4) QA autenticado de conversión y borradores; 5) `VITE_F2_TRUCK_CONFIRM=true`, publicar y QA de confirmación. **Reversión** inversa; la función vuelve al contenido de `8589575` (igual a la v1 desplegada).
- **Con indicador apagado:** grilla y tablero T2, gallina, KG excluidos y avisos de capacidad. **Solo con el indicador, después de certificar el servidor:** confirmación, ocupación compartida, densidades de pollo y vehículos para operador o supervisor. El pollo en unidades no se asigna antes de ese paso.

### AVZ-T2-09: reglas de asignación T2 (prevalece sobre AVZ-T2-08; ver AVZ-T2-10)

Parte de `f1bbb82`. Nada instalado, desplegado, activado ni publicado.

- **Confirmación:** operador o supervisor de la jornada y sede (`day_members` cualquier nivel o `supervisor_scope`); `actor_scope` solo no basta (`EVAL_CONFIRM_DENIED`). Sin concesiones a usuarios.
- **Vehículos:** `public.fleet_units` (`id`, `capacity_crates`), solo camiones activos. Con la protección instalada se leen por `f2_eval_vehicles` (id, placa, capacidad) para operador o supervisor de la jornada y sede; antes, solo administración y programación T1. Sin capacidad: 0 y «Capacidad no configurada». Los cuatro ficticios siguen rotulados para evaluación.
- **Identidad:** jornada, sede del titular de la sesión y `fleet_units.id` (`trailerVehicles`); sin vehículo, la referencia visible.
- **Densidad:** `purchase_order_items.birds_per_crate` de compras no anuladas de la jornada, por nombre de proveedor y producto. **Con los datos actuales no resuelve ninguna línea de pollo:** ver «Comprobación de nombres».
- **Gallinas:** conversión y jaba adicional por reparto conformes. **Jornada compartida:** una sola sesión, confirmación de la carga completa; entre sesiones individuales, `EVAL_TRUCK_SHARED`.

**Comprobación de nombres (solo lectura, 18/12):** de 19 313 líneas en UND que no son gallina ni pavo, **0** tienen un producto igual al de compras (pedidos: presentación `vivo`, `cerrado`, `destripado`…; compras: `pollo macho/hembra`, `pollo brasa macho/hembra`). Proveedor: 8 931 coinciden, 102 no, 10 280 sin proveedor. No hay identificadores ni equivalencias en los pedidos. Una equivalencia por proveedor + jornada + sexo (no implementada; decide Roberto) tendría densidad única en 559 de 563 combinaciones de compra y alcanzaría hasta 4 557 líneas con macho/hembra; 4 354 solo tienen cantidad general y por jornada y proveedor la densidad es única en 52 de 303.

**Permisos propuestos (en el candidato, sin instalar):** `EXECUTE` a `authenticated` en `f2_eval_truck_status`, `f2_eval_line_densities` y `f2_eval_vehicles`; `f2_eval_actor_site`, `f2_eval_vehicle_active`, `f2_eval_vehicle_list` y `f2_eval_purchase_densities` solo para `f2_eval_executor`. Ningún rol gana `SELECT` sobre las tablas de origen. Las densidades no se limitan por ruta NET09: cualquier usuario con acceso a la jornada puede consultar las aves por jaba de un proveedor y producto.

**Dependencias verificadas en Supabase (18/12):** `20261216250000` y `20261217200000` instaladas; `sites` (1 activa), `site_users` (vacía: se usa la única sede), `fleet_units`, `purchase_orders`, `purchase_order_items` existen, de `postgres`, sin RLS forzada; el candidato no está instalado. Vigentes: 1 `day_members`, 0 `supervisor_scope`.

**Instalación (con autorización):** 1) `supabase/candidates/20261218100000_f2_evaluation_truck_confirmation.sql` como `postgres`; 2) función Edge `f2-order-limits` (envía proveedor); 3) aplicación; 4) `VITE_F2_TRUCK_CONFIRM=true` y nueva publicación; 5) QA autenticado. **Reversión:** 1) indicador apagado y publicar; 2) aplicación anterior; 3) `f2-order-limits` anterior; 4) `…truck_confirmation.rollback.sql`. No borra sesiones; las confirmaciones quedan sin protección.

**Certificado: `94e14a8`.** CI con PostgreSQL 17 en verde, cuatro trabajos ([ejecución 50384102935](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/50384102935)): prueba SQL de confirmación, tres carreras, reversión y pruebas de pantalla. En local, además, suite de límites con y sin candidato (PostgreSQL 18). Sin prueba autenticada.

### AVZ-T2-08: decisiones funcionales de Roberto

El checkpoint certificado `367dac8` (HANDOFF `58f4ee9`) se conserva como referencia.

- **Capacidad:** el exceso solo alerta (nominal, asignadas y exceso); ya no impide confirmar, ni en pantalla ni en el candidato (`EVAL_TRUCK_CAPACITY` retirado).
- **Pavos:** 2 por jaba con redondeo hacia arriba por sexo (5 M y 3 H = 5 jabas), también en cada camión; saldo en unidades por sexo.
- **KG:** fuera de la asignación T2, de la capacidad y de los saldos de camión; la información comercial no cambia. El candidato les da cero jabas. No se toca inventario de brasa. El pollo en UND sigue sin equivalencia.
- **Gallinas:** Doble /6 y Roja /10. Si repartir entre camiones ocupa jabas de más, la pantalla lo indica como **criterio técnico pendiente de conformidad funcional**.
- **Camión compartido:** se identifica por jornada y nombre entre las sesiones de todos los operadores (hay una sola sede activa; una segunda sede exige incluirla en la clave). En el candidato: nadie carga ni confirma un camión confirmado por otro (`EVAL_TRUCK_TAKEN`) ni confirma uno con carga ajena (`EVAL_TRUCK_SHARED`; debe retirarse antes), y `f2_eval_truck_status` devuelve solo camión, jabas y confirmado de otras sesiones. Esa función agrega **un permiso de ejecución a `authenticated`** dentro del candidato, con la misma verificación de acceso de la sesión. La pantalla lo consulta al cargar, al guardar y con «Actualizar camiones» (no en tiempo real); el control definitivo es del servidor. No hay maestro de camiones ni capacidades reales.
- **`f2-order-limits`:** sin cambios nuevos; transmite las líneas (con proveedor) y la conversión se hace en SQL. Sigue sin desplegar.
- **Límite del control de capacidad:** la capacidad registrada es de cada sesión; dos operadores pueden tener capacidades distintas para el mismo camión.

**Propuesta de autorización para confirmar (no aplicada; decide Roberto):** reutilizar permisos existentes, sin conceder nuevos: puede confirmar quien tenga `supervisor_scope` vigente de la jornada, o nivel `supervisor`/`superior` en `day_members`. Hoy hay 0 supervisores y 1 miembro de nivel operador: con esa regla nadie podría confirmar hasta que el responsable asigne ese nivel a alguien. La alternativa (cualquier `actor_scope` vigente, 2 hoy) no se asume. La regla se agregaría al candidato antes de instalarlo; hasta entonces `VITE_F2_TRUCK_CONFIRM` sigue apagado.

**Instalación controlada:** igual que arriba (candidato, función, cliente, indicador), con la regla de autorización decidida antes del paso 1; reversión en orden inverso (el `.rollback.sql` retira también `f2_eval_truck_status`). Instalar el candidato es independiente de encender el indicador, pero el candidato por sí solo no restringe quién confirma.

**Preguntas pendientes:** quién puede confirmar; conformidad de la jaba adicional por reparto; equivalencia del pollo y demás líneas en UND; capacidades reales de los camiones.

**Validación:** PostgreSQL 18 local (conversiones, camión compartido, carrera sobre el mismo camión y sobre el mismo pedido, reversión, suite previa de límites) y pruebas `f2*` de la CI en verde; tablero revisado en navegador con datos sintéticos. **CI integrada con PostgreSQL 17 en verde sobre `f1bbb82`** ([ejecución 50377555188](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/50377555188), cuatro trabajos). Sin prueba autenticada. Nada instalado, desplegado, activado ni publicado.

## Checkpoint 18/12/2026, cargador ante limitaciones de SharePoint (Lima) — superado en parte por la sección anterior

- **Publicado en producción de evaluación: `8589575`** (rama `codex/f56a4-operational-boundary-20261212`, CI completa en verde; Vercel alias avelizafase2; verificación pública superada). Mismos seis indicadores VITE que `4959f66`; báscula física apagada.
- **Función `p07-verified-order-read` v18** (despliegue puntual autorizado; `verify_jwt` activo, sin listado por día). Los 6 archivos desplegados son idénticos a los del commit. Único cambio frente a v17: `handler.ts` propaga `retry_after_s`/`Retry-After` en los 503 originados por 429 o 503 de Microsoft. Reversión: redesplegar la función desde `b5d9600` (contenido de v17).
- **Cargador:** reintentos automáticos acotados (5 por pedido, 40 en total, conservados entre reanudaciones automáticas), espera de Microsoft respetada (si supera 15 min, el botón manual queda bloqueado hasta esa hora), concurrencia reducida ante limitación, errores permanentes sin reintento, y zonas de entrega consultadas después de los pedidos.
- **Medición autenticada única (cuenta de lectura net09, jornada 01/12, solo por la interfaz, sin escrituras):** 270 autorizados → **266 verificados, 4 rechazados**; grilla Bambúes **204 pedidos**; pedidos completos en **147 s** y zonas 37 s más (antes ≈10 min con reintentos manuales); 270 lecturas, promedio 3,0 s, máximo 5,7 s; **0 respuestas de limitación, 0 reintentos automáticos, 0 intervenciones**. Totales por proveedor sin cambios (REDONDOS 933/572, SANTA ELENA 238/192, ROCIO 371/0).
- **Límite de la medición:** Microsoft no limitó en esta corrida, así que los reintentos están validados solo con pruebas sintéticas.
- **Cuatro pedidos no verificados:** los cuatro responden 409 con `no_verified_lines` únicamente, con SharePoint en 200. La cabecera existe, es única por Title y estable durante la lectura, pero no tiene líneas de detalle asociadas por Title. Clasificación: **inconsistencia de datos en el origen** (no es fallo temporal, rechazo de autorización ni fuente modificada). Si pertenecen a Bambúes no está determinado: el 409 no devuelve zona. Identificadores en `AVELIZA_PRIVATE` (no versionados). Pendiente que Roberto decida su tratamiento.
- **Rendimiento pendiente (estructural):** cada pedido repite varias consultas a Graph, incluida la del maestro de clientes para el teléfono. No se añadió caché comercial; la mejora de fondo es PERSIST-07 (no activado).
- **Control Rod:** el permiso temporal de superficie de autenticación (solo para `f2SelectiveOrderTransport.qa.mjs`, valores sintéticos) fue revocado por el operador. Sus condiciones quedan registradas pero no se aplican técnicamente: abre el dominio completo mientras está vigente.
- **Pendiente para Roberto:** lo listado en el checkpoint siguiente (persistencia y cierre sin recepción en tráiler acordado, contraste con Power BI, los 4 pedidos). Asignación de pedidos y pesadas sin iniciar.

## Checkpoint 18/12/2026 (Lima) — superado en parte por la sección anterior

- **Publicado en producción de evaluación: `4959f66`** (Vercel, alias avelizafase2; verificación pública superada). Compilado con VITE_ENABLE_P07_SELECTIVE_READ, VITE_ENABLE_F2_EVAL_PERSISTENCE, VITE_F2_CAPTURE_ANNULMENT, VITE_F2_ORDER_LIMITS, VITE_F2_SEX_REDISTRIBUTION y VITE_F2_CLOSE_WITHOUT_RECEPTION activados; la báscula física sigue apagada.
- **Función `p07-verified-order-read` v17** desplegada desde el contenido certificado de `16767583` (`verify_jwt` activo, sin listado por día; devuelve `zone` y `customer_phone` por coincidencia exacta y única).
- **QA autenticado (18/12, cuenta de lectura net09, solo por la interfaz; sin extraer el token; sin escrituras):**
  - Carga de la jornada 01/12: 270 identificadores autorizados → 266 pedidos verificados + 4 no verificados (409 `order_not_verified`). Grilla Bambúes: **204 pedidos** (esperado ≤208); excluidos 14 de otra zona (Trapiche) y 48 sin zona, exactamente como en la conciliación previa. Teléfono visible en 199 de 204.
  - **Rendimiento:** 287 lecturas correctas por pedido, promedio 2,9 s, máximo 7,9 s (referencia previa: 3,5–4,0 s). La carga completa **no termina de una sola pasada**: Microsoft Graph responde 429 `activityLimitReached` (20 respuestas 503 `rate_limited` de la función), el cargador se detiene y hay que pulsar «Reintentar desde interrupción» ~4 veces; ≈10 min de reloj en total con esperas manuales. La función de zonas de entrega `f2-delivery-zones-read` comparte la cuota de SharePoint (31 respuestas 502 por 429 en la misma ventana) y agrava el problema. **Hallazgo abierto**: reintento automático con espera (Retry-After) en el cargador y no lanzar zonas de entrega en paralelo.
  - **Totales comerciales de los 204 pedidos (para contrastar con COMPRAS_PEDIDOS_V03):** JABAS 102 líneas = 2306 (M 1542 / H 764); UND con sexo 85 líneas = 2970 (M 2018 / H 952); UND sin sexo 142 líneas = 1589; KG 16 líneas = 139; 7 líneas sin cantidad. La grilla distribuye por proveedor (no por producto): M/H por proveedor = REDONDOS 933/572, SANTA ELENA 238/192, ROCIO 371/0 (jabas). UND no se mezcla con JABAS.
  - **Rutas:** 5 rutas de Bambúes visibles (RT-000546/547/548/550/551) y 2 de otra sede no mostradas; la jornada tiene además RT-000549 cerrado con recepción, jabas y guía bloqueadas.
  - **Alertas M/H:** al subir (5→6, +1) y bajar (5→4, −1) el total de una línea aparece la alerta roja y «Guardar cambios» queda bloqueado hasta confirmar; al volver a 5 la alerta desaparece. Prueba sin guardar.
  - **Cierre sin recepción:** el botón «Cerrar tráiler» está habilitado en los 5 tráileres abiertos con 0 recibido. **No se cerró ninguno** (no hay tráiler de prueba; los 5 son reales).
  - **Sedes desde la base:** la interfaz consulta `sites`, `site_commercial_zones` y `site_destinations` (HTTP 200). Para esta cuenta, sin sede asignada, la base devuelve 0 filas (RLS comprobada) y se usa el respaldo de `sites.ts`; ese respaldo solo decide qué pedidos se muestran, no amplía permisos (las concesiones del servidor siguen siendo 270). Provisional hasta definir asignaciones reales; no se asignó ningún usuario.
- **Pendiente para la revisión funcional de Roberto (manual):** persistencia de recepción/jabas/guía y cierre sin recepción en un tráiler que se acuerde (no existe uno de prueba), contraste de totales con Power BI, y decidir el tratamiento de los 4 pedidos no verificados.
- **No iniciado:** asignación de pedidos y pesadas. Sin cambios en T1/SharePoint, inventario productivo, básculas físicas ni distribución general T2.

## Checkpoint 17/12/2026, cierre del incremento (Lima) — estado vigente

- **Publicado:** `16767583cf8c5242408fb29c17442fd871538b7c` (CI verde, 4/4 trabajos) en https://avelizafase2.vercel.app con `VITE_F2_SEX_REDISTRIBUTION=true` y `VITE_F2_CLOSE_WITHOUT_RECEPTION=true`. Verificación pública: HTML, 4 activos, CSP y rutas restringidas.
- **Instalado en la base (17/12):** sedes (`public.sites`, `site_destinations`, `site_users`, `site_weighing_points`, `site_commercial_zones`; RLS: lectura propia o administrador, escritura solo administrador; anon/public sin permisos; configuración inicial Bambúes = ATE+BAMBUES+BRASA+SJL y destino T1 BAMBUES); cierre de tráiler sin recepción (`trailer_event_valid`: `received` nulo = no registrada, 0 = registrada en cero); M/H (`order_limits_trigger`: toda alteración del total M+H, al alza o a la baja, exige confirmación registrada con original, modificado, diferencia, autor y fecha; error `EVAL_ORDER_UNCONFIRMED`). La sesión existente (revisión 11) conservó su huella antes y después. Reversiones: `supabase/candidates/*.rollback.sql`.
- **Grilla:** la alteración del total se aplica, muestra ALERTA por línea y no permite guardar hasta confirmar; volver al total pedido retira la confirmación. Pedidos de la sede por zona comercial (vacía = sin asignar, se informa el conteo); el teléfono se muestra cuando la función lo devuelve. La zona de la sede está en `src/f2Live/sites.ts` (referencia en `site_commercial_zones`; la pantalla aún no la lee de la base).
- **Conteos 01/12:** cabeceras 542; Bambúes 420 (ATE 99 + SJL 272 + BAMBUES 8 + BRASA 41); pedidos autorizados 270 para Juan y 270 para Roberto (el mismo conjunto, vigentes hasta 24/12 04:59 UTC); de los autorizados, 208 son de Bambúes, 14 Trapiche, 48 sin zona (no se asignan). Recuperados en la grilla: pendiente de medir con sesión real tras desplegar la función (esperado ≤ 208).
- **Función `p07-verified-order-read` NO desplegada** (sigue v16 desde 0da689d). La versión mínima está en el commit publicado: sin listado por día, con optimizaciones, `zona` de la cabecera y `customer_phone` desde TBM_CLIENTE.CELULAR solo con coincidencia exacta y única por nombre (si no, `null`; nunca se devuelve el maestro; fallo del maestro no invalida el pedido). El despliegue por la herramienta de Supabase fue denegado por el clasificador del modo automático; pendiente de que Juan lo apruebe o lo ejecute. Sin despliegue la grilla funciona como antes (sin zona no se filtra; sin teléfono).
- **Prueba integrada:** `node scripts/qa/f2IncrementIntegrated.qa.mjs` (7 ejes, sintética, sin cerrar tráileres reales): PASS. La medición de tiempo de carga real y la comprobación con sesión autenticada quedan para después del despliegue de la función.
- **Control Rod:** habilitación `habilitar-edicion.cjs` (dominio protected_destructive_ops, esta sesión, 1 h) creada por Juan; revocar con `revoke` al terminar. Las condiciones del permiso solo se registran; el hook no las hace cumplir. Ante un bloqueo no se repite la operación por otra herramienta.
- **Sin cambios:** T1, SharePoint (solo lecturas), inventario productivo, balanzas físicas, distribución general T2, asignación de pedidos y pesadas.

## Checkpoint 17/12/2026, noche (Lima) — superado en parte por la sección anterior

**Publicado y verificado (autorizado):** `8927b5f` (= `e9e08fa` + lectura de rutas T1 también para `administrator`; la autorización sigue siendo por concesión de ruta, no por perfil; Roberto tiene concesiones vigentes sobre las 7 rutas del 01/12, la pantalla debe mostrarle las 5 de Bambúes; no comprobado con su sesión). Incluye botones legibles, teclado de jabas y filtro por sede.

**Decisiones de Roberto (17/12), con candidatos y pantalla, nada instalado:**
- *Sede comercial:* Bambúes = zona ATE + BAMBUES + BRASA + SJL, en `TBR_CLIENTES` (cabecera del pedido), campo `zona` (texto). Vacío no se asigna (01/12: ATE 99, SJL 272, BRASA 41, BAMBUES 8, TRAPICHE 29, vacío 93 de 542 cabeceras). Distinto de `Modulo` y de la zona de entrega. Candidato `20261217300000_f2_sites` (sedes, destinos T1, usuarios, puntos de pesaje y `site_commercial_zones`; solo administradores escriben). Falta que la función de pedidos devuelva `zona` (cambio de función + despliegue).
- *Teléfono:* `TBM_CLIENTE.CELULAR`, unido por nombre (`cliente` = `Title`; 541 de 542 únicas ese día, sin nombres repetidos en el maestro). No hay identificador de cliente en el pedido; 1333 de 2138 clientes tienen celular. Leer esa lista es una fuente nueva: requiere autorización de lectura comercial y cambio de función.
- *Macho/hembra:* «que alerte si lo alteran». Candidato `20261217200000` ajustado: M+H puede superar lo pedido solo con confirmación registrada (original, modificado, diferencia, autor, hora); pantalla con alerta y botón de confirmación, tras `VITE_F2_SEX_REDISTRIBUTION`. El pedido comercial no se modifica.
- *Cierre sin recepción:* candidato `20261217310000` (línea cerrada con `received` nulo, nunca se copia lo programado; el servidor sigue bloqueando registros posteriores al cierre); pantalla con advertencia y «Cerrar sin recepción», tras `VITE_F2_CLOSE_WITHOUT_RECEPTION`. Con el servidor actual esos cierres se rechazan, por eso van con el SQL.

**Función `p07-verified-order-read`:** sin desplegar. El repositorio ya trae el listado por día (`f2_can_list_day`), que no existe en la base; hay que desplegar una versión mínima (línea base `0da689d` + optimizaciones de `aa90357`). Armarla desde Bash lo bloqueó Control Rod; falta permiso oficial. Rendimiento: sin medición nueva.

## Checkpoint 17/12/2026, segunda tanda (Lima) — superado en parte por la sección anterior

**Publicado y verificado (autorizado, versión intermedia de evaluación; no es conformidad de la grilla):** `717c61b`. En esa versión los botones «Guardar cambios» y «Aplicar» se leen mal (texto oscuro sobre fondo de color).

**Preparado en `aa90357` (CI 50152592686 aprobada), sin publicar ni desplegar:** botones legibles, columna de cliente más ancha (filas compactas), teclado táctil en configuración de jabas y lectura de pedidos más rápida (función `p07-verified-order-read`: reutiliza credencial de aplicación y verificación de columnas, y solapa lecturas independientes; el permiso por pedido no cambia).

**Rendimiento medido (registros del 17/12, versión anterior de la función):** p50 3,5–4,0 s y p95 hasta 5,1 s por pedido; unos 40 pedidos cada 37 s. 270 pedidos serían unos 3–4 min. No se ha observado una carga completa de 270 ni medido la mejora (requiere desplegar).

**Revisión visual (navegador, datos sintéticos, 768×1024):** arrastre de pedidos, teclado, aplicar, guardar simulado y teclado de jabas funcionan. El arrastre se probó con puntero simulado, no con el dedo en una pantalla táctil.

**Sede (implementada en `e9e08fa`, CI 50157215675 aprobada, sin publicar; incluye `aa90357`):** `src/f2Live/sites.ts` lista las sedes y sus destinos; Tráileres y grilla muestran solo las rutas cuyo destino, leído con `t1_ro_route_supply_v1`, es Bambúes; las de otra sede se cuentan y las no verificadas se ocultan con aviso. Caso de 7 rutas → 5 probado con datos sintéticos en `f2DaySupply`; no verificado en la web. «Compras consolidadas» se rotula «todas las sedes» (su fuente no tiene destino). Sin selector ni sede por usuario (requiere tabla y permisos nuevos). Desarrollado con habilitación temporal de Control Rod creada y ya revocada por el responsable.

**Hallazgo previo, no modificado:** la consulta de rutas T1 exige perfil `net09_viewer` (`intF037MinimalRoute`); con una cuenta `administrator` muestra «consulta no disponible» aunque `T1SupplyContext` admite ese perfil.

**Teléfono y sede del pedido:** sin fuente conocida; hay que ver las columnas de `TBM_CLIENTE` y de la cabecera de pedidos en SharePoint con una sesión iniciada por el responsable.

**Cierre de tráiler:** se mantiene la exigencia de recepción.

**M/H:** candidato `20261217200000` (y reversión) probado en CI, sin instalar. Trazabilidad: el pedido comercial no se modifica y cada guardado queda en el historial de la sesión con su autor.

## Checkpoint 17/12/2026, tarde (Lima) — superado en parte por la sección anterior

Código en `717c61b` (CI 50147970023 aprobada), rama `codex/f56a4-operational-boundary-20261212`. **No publicado; nada instalado; sin cambios en base, permisos, T1 ni SharePoint.** La web sigue en `3dea01f`.

**Cierre de tráiler:** la sesión del 01/12 no tenía ningún evento de cierre ni guardado rechazado. RT-000547 no tenía recepción registrada (el cierre la exige) y el panel de confirmación quedaba al final de la ficha. Ahora aparece junto al botón, dice que el tráiler sigue abierto y qué falta. Recarga y otro operador tras un cierre confirmado: cubierto en `f2TrailerSync`.

**Grilla:** se cargan todos los pedidos autorizados (antes, lotes de 40; unos 3 min estimados para 270). No está conciliado contra Power BI `COMPRAS_PEDIDOS_V03`. La réplica PERSIST-07 no sirve (detalle sin línea base, worker apagado). Columnas de proveedor de la jornada, teclado táctil (también en recepción), reordenar pedidos y zonas, columnas de cliente y teléfono (sin fuente: «—»), «Guardar cambios» con confirmación del servidor.

**Proporción M/H:** apagada (`VITE_F2_SEX_REDISTRIBUTION`). Candidato `supabase/candidates/20261217200000_f2_evaluation_sex_redistribution.sql` (con reversión), probado solo en CI. Activarla requiere instalarlo y publicar con la variable.

**Sede (pendiente):** el filtro por destino no se implementó; el control de gobierno bloqueó el comando y no se reintentó por otra vía. Hoy el 01/12 muestra 7 rutas; 5 son de Bambúes. `public.destinations` sirve de catálogo; no existe sede por usuario.

**Preguntas a Roberto:** cómo se asigna un pedido a una sede; si un tráiler puede cerrarse sin recepción; si M/H debe conservar el total; columna de teléfono en `TBM_CLIENTE`.

## Checkpoint 17/12/2026 (Lima) — Tráileres programados (superado en parte por la sección anterior)

**Prioridad (reunión funcional del 17/12):** avanzar pantalla por pantalla, con persistencia, antes de la siguiente. La grilla de ventas no se modifica sin revisar antes esta pantalla. Jornadas reales, distribución T2 e inventario se conservan sin ampliarse.

**Publicado el 17/12:** web `3dea01fbe3703837b0f3bb33a587444d0a603074` (CI 50119904697), verificada archivo por archivo contra su manifiesto; balanza física desactivada; la publicación no cambió base ni permisos. Anterior, para volver atrás: `9ae8e4663cb8744d8c830499995511beb3fecc2e`.

**Guardados rechazados (en `3dea01f`):** la ficha del tráiler distingue pendiente, guardado, rechazado y sin confirmar; el cierre solo se muestra «Cerrado» tras confirmarlo el servidor. «Recuperar versión vigente» trae lo del servidor sin escribir y lista lo que no se guardó; si hay otros cambios sin guardar, no reemplaza nada. Probado con servidor sintético (`scripts/qa/f2TrailerSync.qa.mjs`); no verificado visualmente en la web publicada. Desarrollo de esta pantalla **detenido hasta la revisión funcional con Roberto**.

**QA autenticado aprobado 10/10** por el responsable (01/12, RT-000546): jabas, recepción, guía, recarga y cambio de jornada. El tráiler quedó abierto.

**Contenido:**
- Rutas T1 programadas, sin las anuladas. «Declarado en granja» sale solo del registro del chofer en T1; sin registro es cero.
- «Recibido en local» por producto y diferencia recibido − declarado; lo programado y lo declarado no se reescriben. Corregir pide motivo.
- Jabas por tipo, con cantidad o sin ella. Guía por tráiler (número, bruto y neto, opcionales).
- Abierto/cerrado con filtro. El cerrado conserva lo confirmado aunque T1 cambie; no hay reapertura.
- Persiste en la sesión de evaluación (`trailerEvents`, solo se agrega; sin migración). La pantalla recupera al entrar y guarda cada registro; no reemplaza registros guardados que no tenga cargados.
- Retirado de la pantalla «Saldos entre jornadas»; «Distribución de la jornada» queda oculta (`VITE_F2_DAY_ASSIGNMENTS`). La lógica se conserva.

**Límites vigentes:**
- Lo no guardado vive solo en la pantalla: se lista en la ficha y el navegador avisa antes de cerrar o recargar, pero no sobrevive a la recarga.
- Sin cargas de chofer en rutas de diciembre: «Declarado en granja» se ve en cero.
- El panel «Recepción al descargar y merma de traslado» se conserva hasta consultarlo con Roberto.
- La grilla mantiene el comportamiento publicado (usa lo recibido en local si está registrado; si no, lo programado). Falta validar con Roberto cuándo usar cada cantidad.

### Instalado y compartido el 17/12 (autorizado por el responsable)

- `20261217100000` (registros solo agregados, bien formados; cerrado sin más registros) y `20261217110000` (en jornada compartida exigen la ruta T1). Funciones idénticas a las del repositorio; `.verify.sql` = `VERIFY_OK`; instalador sin `set`/herencia, como antes.
- Jornada 01/12 compartida con Roberto Sheldon (identidad comprobada), nivel `operador`, hasta el 23/12 23:59 (Lima). Alcance: **toda** la jornada de evaluación. Sin pedidos ni rutas nuevas; sin distribución T2.
- Sesión antes y después: revisión 4, 3 registros, `md5((payload->'trailerEvents')::text)` = `eb013b292257fa2cc5786c94a0d5b792`, payload `489e8c3730d3033e3f9b65ae7be8d6dc`.
- Sobre la base, en bloque deshecho: ambos pueden leer la sesión; rutas no autorizadas `EVAL_DENIED`; mal formado, quitar y editar registros rechazados. El rechazo tras un cierre se probó en tabla temporal y CI; ningún tráiler real cerrado.
- No probado: carga de la pantalla con la cuenta de Roberto.

Retiro, en orden inverso: `supabase/operations/f2_share_evaluation_day_20261201.revoke.sql`, `110000.rollback.sql`, `100000.rollback.sql`. Ninguno modifica sesiones.

### Prueba de concurrencia (pendiente; sin cerrar tráileres)

A = responsable, B = Roberto; ambos en Tráileres, 01/12. Recargar antes para tomar la versión publicada.
1. Ambos cargan: ven jabas, recepción y guía de RT-000546.
2. B cambia el número de guía de RT-000546 y espera «Guardado en el servidor» en la ficha.
3. A, sin recargar, configura jabas en RT-000546: la ficha muestra «NO GUARDADO» y su cambio listado.
4. A pulsa «Recuperar versión vigente»: ve la guía de B y el aviso con lo que no se guardó.
5. A repite su cambio: «Guardado en el servidor».
6. B recarga: ve ambos.
7. Solo lectura: registros originales intactos, más los dos nuevos en orden.

El cierre real queda reservado para la demostración (no hay reapertura).

## Checkpoint 16/12/2026, noche (Lima) — T2 pendiente de instalación

**Incremento T2 certificado:** `ed65e56fcdea378dfdb1f92a3fe9ab78b51470e2`, CI 49932592537 aprobada, **pendiente de instalación y despliegue**. Posterior a ese SHA solo hay texto de interfaz y este HANDOFF.

**Publicado:** web `7fc2c01` (inventario y balanza física desactivados). QA autenticado del 01/12 satisfactorio según el responsable (sobre `d414d87` y función v16). **Instalado:** hasta `20261216270000`.

**Contenido del incremento** (propuesta pendiente de validación funcional):
- `20261216280000`: jornadas reales; reemplaza la ventana 01/11–07/12 en las dos funciones de lectura y en la restricción de `order_grants` (condiciones comprobadas contra la base en solo lectura el 16/12).
- `20261216290000`: el superior abre y habilita; el Supervisor distribuye solo lo que tiene; el pesador usa lo recibido; cada entrega y retiro queda registrado.
- Función `p07-verified-order-read`: `{delivery_date, list:"day"}` devuelve números de pedido solo si `f2_can_list_day` lo concede.
- Web: «Distribución de la jornada» en «Tráileres programados».

**Siguiente paso operativo:** validación funcional de la jerarquía y, después, activar en este orden, cada paso con autorización propia: instalar 280000; instalar 290000; desplegar la función; publicar la web; asignar funciones T2; probar una jornada con usuarios reales.

**Dependencias y límites:**
- Decidir si retirar al Supervisor debe retirar también lo que entregó a pesadores (hoy no).
- Cuentas: falta la del Supervisor Logístico y confirmar las de los pesadores; sin función T2 nadie aparece en el equipo.
- `FechaEntrega` debe estar indexada en SharePoint (no comprobado en real); la lista por fecha puede ser parcial.
- Sin conteo inicial ni prueba física de balanza; inventario apagado.

**Control Rod:** habilitación y permiso temporales revocados por el responsable. El control decide por palabras del comando o nombre de archivo; puede bloquear texto inocuo en español.

## Checkpoint 16/12/2026 17:50 Lima (superado)

**Publicado:** web `d414d87`; función `p07-verified-order-read` v16 desde `0da689d` (los 6 archivos desplegados coinciden con el commit; las otras 17 funciones sin cambios). Versión anterior v15: `0f08410`.

**Instalado:** hasta `20261216270000`; inventario apagado, 0 funciones T2, 0 concesiones posteriores al 07/12, ventana 01/11–07/12 vigente en la base. Balanza física desactivada.

**Comprobado tras desplegar:** sin usuario válido se responde 401 sin detalle; origen ajeno 403; RPC anónimas denegadas. Prueba local: fallos del servidor, red o tiempo no autorizan ni filtran texto interno. En la lectura de un pedido, un fallo de la comprobación de alcance se informa como 403 (deniega, pero no distingue la causa).

**Pendiente de comprobar:** una consulta autorizada real sobre v16 (requiere sesión de usuario; la última correcta registrada fue sobre v15) y el rechazo de una fecha posterior al 07/12 con usuario autenticado.

**Preparado, sin publicar ni instalar:**
- `20261216280000` corregido: buscaba la ventana en minúsculas y la base la tiene en mayúsculas, por lo que habría fallado. La nueva búsqueda coincide una vez en cada definición real (comprobación de solo lectura).
- Panel «Inventario operativo» en Almacén y stock (saldo, conteo, recepción, traslado; clave estable al reintentar).

**Para una jornada real faltan:** decidir quién concede pedidos y rutas por día, cuentas y funciones T2, instalar `…280000`, activar el inventario y el conteo inicial.

## Checkpoint 16/12/2026 17:35 Lima (superado)

**Publicado:** `d414d87d2521bae8803eda8bd696356f8d0656a2` en `avelizafase2`; balanza física desactivada.

**Instalado:** hasta `20261216270000`, con las correcciones de `5782fd3` (CI de `bac5c7f`: 49918056774, en verde).
- `…260000`: el candidato de `d414d87` fallaba completo por omitir un valor por defecto; la versión instalada solo cambia la puerta de lectura y conserva cuerpo, firma y permisos.
- `…270000`: admite `COUNT` en recibos; el reconteo guarda el saldo anterior; el reintento devuelve la misma respuesta; apagado se rechaza antes de mirar identidad.
- Comprobado en la base: ninguna función T2 asignada (2 filas previas intactas), 540 concesiones de pedidos sin cambios, listado global de ventas igual, sesión de evaluación 1 (revisión 1), 0 miembros, estructuras de `public` sin cambios, inventario apagado y vacío, `RECEIVE`/`MOVE`/`COUNT` rechazados.

**Preparado, sin desplegar ni instalar:**
- Fuente de `p07-verified-order-read` recuperada (v15 desplegada, `0f08410`) y cambio posterior que quita su ventana fija: la base pasa a ser la única que decide fechas. Puede desplegarse antes de `…280000` sin cambiar el comportamiento actual.
- `20261216280000` (jornadas reales). Orden: desplegar la función, instalar, abrir jornada.

**Pendiente:** decidir quién concede pedidos y rutas por día; pantalla del inventario operativo; identidades de pesadores, conteo inicial, QA de Roberto, JR/CI/`SL` y balanzas.

## Checkpoint 16/12/2026 17:10 Lima (superado)

**Publicado:** `9f6609a33c53178038495f60bfab524de8f31f30` en `avelizafase2`; balanza física desactivada.

**Instalado:** hasta `20261216250000` (jornada compartida), sin miembros. Comprobado con datos de prueba revertidos: guardado individual y dentro del límite guardan; exceso, pedido sin referencia y tara errada se rechazan; ruta y proveedor ajenos se deniegan; sesión intacta (1, revisión 1); rol instalador sin `SET`, `INHERIT` ni `CREATE`. La recuperación con sesión real en la web no se probó.

**Preparado, sin publicar ni instalar** (`d414d87`, CI 49915817869 en verde, incluye reversiones):
- `20261216260000`: funciones `T2_PESADOR`, `T2_SUPERVISOR`, `T2_SUPERIOR` en `t2.operational_duties` sobre perfiles `net09_viewer`; puerta `can_read_verified_orders` solo para pedidos concedidos uno a uno. No toca el listado global de ventas.
- `20261216270000`: inventario sobre `t2.inventory_*` (kg, aves, jabas; almacén móvil; conteo; saldo acreditado). **Se instala apagado** (`t2.f2_inventory_control.enabled=false`).
- `20261216280000`: sin ventana fija 01/11–07/12 y apertura de jornada por el nivel superior.
- Web: un solo corte (medianoche de Lima) para todos.

**Para activar operadores faltan:** cuentas `net09_viewer`, su función T2, concesiones de pedidos y rutas por persona y día, y abrir la jornada. La plantilla privada de `day_members` sigue valiendo para la jornada 01/12.

**Bloqueos:**
1. Las concesiones de pedidos por día se cargan hoy por SQL; falta decidir quién las otorga en operación.
2. `p07-verified-order-read` tiene la misma ventana fija y su código no está en esta rama; hace falta para jornadas posteriores al 07/12.
3. No hay pantalla conectada al inventario operativo (está apagado); el panel actual es de evaluación.
4. Identidades de pesadores, conteo inicial, QA de Roberto, JR/CI/`SL` y balanzas. Vigencia actual: 23/12 23:59 Lima.

## Checkpoint 16/12/2026 16:45 Lima — cierre operativo (superado)

**Publicado:** `7d79429238a27608423bbcce280a079f94a91c1c` en `avelizafase2`; balanza física desactivada.

**Instalado (evaluación):** hasta `20261216240000`, más `20261216233000` y la función `f2-order-limits`.

**Preparado, sin publicar ni instalar** (`9f6609a`, CI 49912034998 en verde):
- Web: jornadas habilitadas según el servidor; no reemplaza lo que otra persona guardó; conteo inicial (sin generar merma); saldos con lotes, corte recordado en el equipo y almacén móvil.
- `20261216250000`: jornada compartida con permiso por pedido, ruta y proveedor, y `f2_eval_day_shared`. Instalar antes o junto con la web.
- Permisos Supervisor, superior y plantilla de pesadores: en la carpeta privada, sin ejecutar.

**Correspondencia T1:** `rowId` = `route_lines.id` y `routeId` = ruta (verificado en el código). La sesión guardada no tiene orígenes, así que no hay filas reales que contrastar.

**Bloqueos reales de la entrega:**
1. Rol operativo: leer pedidos exige `administrator` o `buyer`. Pesadores y Guzmán necesitan un rol propio (cambio de seguridad por decidir) o recibirían de más.
2. Identidades: correos de pesadores; cuenta de Guzmán inexistente.
3. Las habilitaciones vencen el **23/12/2026 23:59 Lima** y solo cubren la jornada 01/12/2026.
4. QA de Roberto sobre la versión publicada (sin correo nuevo al 16/12).
5. Conteo inicial físico, y JR, CI y `SL`.
6. Balanzas: equipos y conexión en almacén (TI y cliente).

**Propuesta de transición operacional** (cada paso con su autorización y reversible):
1. Instalar `…250000` y publicar `9f6609a` o posterior.
2. Decidir rol operativo y conceder jornadas, miembros y lectura de pedidos y rutas a personas concretas.
3. Sustituir la habilitación por fecha única por jornadas diarias asignadas por Supervisor (hoy se cargan por SQL).
4. Retirar el rótulo de evaluación solo con QA funcional aprobado; movimientos productivos e inventario real requieren un candidato aparte, hoy no preparado.
5. Balanzas: probar en almacén con `VITE_F2_PHYSICAL_SCALE` y `hardware_scope`, hoy apagados.

**Postergable, por decidir** (no impide el flujo): corte configurado en el servidor (hoy por equipo); botón «+» de envases; pantalla para administrar permisos; alertas adicionales.

## Checkpoint 16/12/2026 (tarde) — saldos entre jornadas en pantalla

- **Sin publicar** (rama, `7d79429`, CI 49905667278): panel «Saldos entre jornadas» en Tráileres. Solo lee las jornadas autorizadas (`f2_eval_days`, `f2_eval_session_load`); no guarda ni mueve. Hora de corte configurable en la consulta; sin conteo se marca como movimiento neto. Hoy hay una sola jornada autorizada.

## Checkpoint 16/12/2026 15:45 Lima — publicado e instalado

- **Publicado:** `dfbc52672973ee9c538c5c066a4651a1fa31db74` en `avelizafase2`; el paquete servido coincide con el construido desde ese SHA. Balanza física desactivada.
- **Instalado en evaluación:** `20261216233000`, `20261216230000` (límites) y `20261216240000` (taras). `20261216250000` **no** instalado.
- **Comprobado en la base (bloque revertido, sin persistir):** sin cambios y dentro del límite, guarda; exceso, `EVAL_ORDER_LIMIT`; pedido sin referencia, `EVAL_ORDER_UNVERIFIED`; tara errada y `SL`, `EVAL_TARE`; tara correcta, guarda. Sesión intacta (1, revisión 1); rol instalador sin `SET` ni `INHERIT`; funciones solo para `service_role`.
- **Reversión:** archivos `.rollback.sql`, probados en CI; no ejecutados en la base.
- **Falta:** prueba del recorrido completo en la web publicada con un pedido real (la hace el funcional).

## Checkpoint 16/12/2026 (correcciones previas a instalar)

- **Publicado:** `0905d5c` en `avelizafase2`, balanza física desactivada. La corrección posterior de Cantidad general y `SL` no está publicada.
- **Límites (`20261216230000`, sin aplicar):** Cantidad general se conserva; con M/H solo es demanda en gallinas o Brasa y si no repite M+H. Topes por componente. El rol instalador queda con `SET` e `INHERIT` en falso y el script aborta si no. Igual comprobación en `20261216240000`.
- **`SL`:** código histórico, no se ofrece para pesadas nuevas ni se homologa con `JS`.
- **Jornada compartida (`20261216250000`, no instalar):** exige por persona permiso de cada pedido (incluida la grilla) y de cada ruta T1; lo no verificable niega la sesión. Antes de instalar: confirmar que el instalador puede leer `net09_t1_private.route_grants` y que las filas de la sesión corresponden a `route_lines.id`.
- **Inventario:** `src/f2Live/inventoryBalance.ts` calcula saldos entre jornadas, corte configurable y lotes, sin asumir cero. Aún sin interfaz ni lectura de jornadas anteriores.

## Checkpoint 16/12/2026 (cierre) — definiciones de Roberto recibidas hoy

- **Publicado:** `19bdb53` en `avelizafase2`; función `f2-order-limits` desplegada; `20261216233000` aplicado. `20261216230000` **no** aplicado.
- **Taras (procedencia: comunicación de Roberto del 16/12/2026, 13 códigos; SE por definición previa):** C 7.05, M 7.00, CU 5.10, BM 3.00, BMA 2.20, BA 3.00, BT 2.50, JS 6.80, BJ 4.50, BP 7.10, JM 6.70, JC 6.90, JA 6.20, SE 0. Se agregaron C y JS al catálogo existente (código; T1 no tiene tabla de envases). `SL` 6.8 se conserva y no figura en su lista: confirmar si es el mismo envase que JS. JR y CI pendientes.
- **Rangos kg/ave:** se leen del catálogo de productos de Compras T1 (`products.weight_min_kg/max_kg`); solo alertan. Se retiró la edición manual.
- **Ticket:** reorganizado según la descripción (categoría de precio, resúmenes, horas, mortalidad, firma, control). La imagen de la muestra **no llegó**; validar la maqueta. «P.Salida» muestra el peso bruto, y llegada, salida y control quedan en blanco para escribir.
- **Candidatos sin aplicar:** `20261216230000` (límites), `20261216240000` (tara en servidor), `20261216250000` (jornada compartida y niveles operador/supervisor/superior; requiere el 230000). Orden: publicar web, 230000, 240000, 250000.
- **Cuentas:** Guzmán no existe en Auth; falta autorizar invitación y concesión. Ana Javier: usar la cuenta existente confirmada; sin cambios en T1. SQL preparado fuera de Git.
- **No hecho:** inventario por ubicación/lote y saldos entre jornadas, corte de medianoche, inventario inicial, inmutabilidad en servidor de recolocaciones y transferencias.

## Checkpoint 16/12/2026 (noche) — respuestas funcionales oficiales, sin publicar

- **Publicado:** `cee2d19` en `avelizafase2` para evaluación. La balanza física sigue desactivada.
- **Hecho en la rama, sin publicar:** M/H/Cantidad independientes; tara unitaria solo de catálogo (también en la pesada física); rangos kg/ave vacíos con alerta; autor y aviso pendiente en ajustes de carga; devoluciones con saldo en el camión, recolocación y retorno pesado a almacén; transferencia Temporal→Fijo; ticket imprimible sin importes.
- **Candidatos preparados, no aplicados:** `20261216230000` (límites comerciales en servidor) con la función `f2-order-limits` y la variable `VITE_F2_ORDER_LIMITS=true`; `20261216233000` (chofer y categoría de precio desde T1; publicar antes la web).
- **No hecho:** persistencia compartida entre jornadas (saldo de Fijos, corte de medianoche), inventario inicial, rol Supervisor sin asignar. `relocations` y `transfers` aún no tienen inmutabilidad en el servidor.
- **Requiere intervención:** iniciar sesión en SharePoint para leer los nombres internos de hora y tipo de pedido; tara de JR, C y CI; rangos kg/ave; cuenta de Guzmán (no existe en este proyecto); confirmar la cuenta de Ana Javier antes de conceder permisos.

## Checkpoint 16/12/2026 (tarde) — primer QA funcional (observaciones A–D), sin publicar

- **Base:** publicado sigue `9a26500`. `20261216200000` **aplicado** en Supabase (fuera del historial de migraciones), Supervisor Logístico vacío, sesión existente intacta. `b6c84bb` se publica junto con estas correcciones.
- **A. Tráilers programados:** vista renombrada, sin tarjetas de compras (el lector queda en la Grilla), tabla por tráiler, ajuste de carga con varios productos, motivo e historial (caso 100 Hembra → 80 + 20 probado), jabas previstas por tipo con cantidad opcional. Pendiente por fuente: categoría de precio (la lectura T1 aún no la entrega) y chofer.
- **B. Grilla:** matriz editable por proveedor M/H con balance programado/pedidos/diferencia, bandas por zona y orden manual; el pedido comercial no cambia. Carga de detalles de 4 en 4, pedidos visibles al llegar y zonas en caché (el tiempo real se mide al publicar). Pendiente por fuente: hora y tipo de pedido no están entre los campos leídos de SharePoint.
- **C. Asignación:** cabecera plegada, tarjetas por proveedor, gallinas Doble /6 y Roja /10 hacia arriba sobre el total de la línea, arrastre táctil de zona (pide confirmar tipo de jaba). El límite por pedido, línea y sexo se exige en la interfaz; el servidor no tiene las cantidades comerciales y no puede exigirlo.
- **D. Pesadas:** estación en una pantalla (3 balanzas, teclado, jabas, ave y densidad, 7 listas, grabar/consultar/quitar) sobre la lógica existente; herramientas anteriores plegadas debajo. Sin función por falta de regla o fuente: Variación de Precio, Estándar Ave, Módulos, jabas JR/C/CI sin tara, origen Almacén/Stock anterior.
- **Límites:** balanzas físicas desactivadas; sin escrituras en T1 ni SharePoint. Verificado con pruebas sintéticas y revisión visual local; el arrastre no se probó en una pantalla táctil real.

## Checkpoint 16/12/2026 (10:00 Lima) — recepción y stock publicados

- **Publicado:** `9a265005013142c9f284d393475f5ee20b61044f`. `20261216150000` aplicado (fuera del historial de migraciones; 99 migraciones, `hardware_scope` vacío). Antes de confirmar la transacción, la sesión guardada pasó los validadores; quedó idéntica (revisión 1).
- **Preparado, sin aplicar ni publicar:** `b6c84bbb263e58b2cd5ce9427f280b87cd85a76f` · CI `49825820366` SUCCESS. `20261216200000`: Supervisor Logístico sin asignar, controles contra duplicados y `f2_eval_days()`; aviso de pesadas posteriores al cierre de recepción.
- **Pendiente técnico:** la aplicación sigue con jornada fija; no usa todavía `f2_eval_days()` ni habilita la anulación por Supervisor en pantalla. Persistencia compartida: [revisión](F56B_INTERVENCION_AGRUPADA_20261215.md#persistencia-operacional-qué-se-reutiliza-revisión-1612).

## Checkpoint 16/12/2026 (mañana) — recepción, stock y cierre preparados

- **Publicado (sin cambios):** `4310d68`.
- **Preparado, sin publicar:** `9a265005013142c9f284d393475f5ee20b61044f` · CI `49819564035` SUCCESS · paquete compilado con anulación habilitada y balanza desactivada.
- **Contenido:** recepción con merma de traslado, stock de evaluación con merma de almacén, cierre de carga con hoja provisional y devoluciones. [Alcance, consultas y operación definitiva](F56B_INTERVENCION_AGRUPADA_20261215.md#consultas-para-roberto).
- **Candidato sin aplicar:** `20261216150000_f2_evaluation_operation_records` (validación en servidor de listas y cargas cerradas y registros solo de adición; reversión probada en CI).
- **Límites:** registros de evaluación; sin salidas desde almacén ni existencias anteriores; `4310d68` no conserva los registros nuevos si guarda una sesión que ya los tenga.
- **Siguiente:** autorización para publicar y aplicar; luego QA funcional de Roberto.

## Checkpoint 15/12/2026 (noche) — versión para QA funcional

- **Publicado:** `4310d689ae1a0c06b491f49339923d54786897ee` en https://avelizafase2.vercel.app · CI `49680099687` SUCCESS · 17 pruebas locales.
- **Cambios:** anulación de pesadas habilitada (`20261216100000` aplicado en Supabase, fuera del historial de migraciones; conserva capturas y motivos, recalcula pendientes; reversión en `supabase/candidates`); pesada sustituta enlazada; pesada en lista cerrada no anulable (RF-30); zonas desde `TBM_CLIENTE` (`Title`, `ZONADEENTREGA`) con `f2-delivery-zones-read` v3, solo lectura, coincidencias múltiples sin verificar; listas por cliente, tara precargada y aviso de capacidad.
- **Sin cambios:** balanza física desactivada, `hardware_scope` vacío, sin movimientos productivos ni escrituras en T1/SharePoint, 99 migraciones.
- **No verificado:** lectura de zonas y anulación en la app publicada con sesión de usuario (probadas en CI y pruebas montadas). El bloqueo por lista cerrada y las listas se validan solo en el cliente.
- **Pendiente:** [consultas funcionales](F56B_INTERVENCION_AGRUPADA_20261215.md#consultas-para-roberto); merma, recepción y stock sin implementar; la operación definitiva requiere autorización productiva. Concesiones vencen 23/12 23:59 (Lima).
- **Versión anterior:** `1d9fc66` (sin anulación). No aplica las anulaciones ya guardadas al recuperar: no modificar con ella una sesión que las tenga.

## F56A.4 — scopes cerrados de planificación

Migración aditiva de scopes por actor/jornada/operación/referencia y comprobación de referencias anteriores/nuevas, sin RPC ni grants. Estado, pruebas y bloqueantes en [F56A.4](F2_LIVE_56A4_AUTHORIZATION.md). No activar escrituras alojadas ni asumir que estos scopes sustituyen P07/NET09.

## F56A.3 — barreras privadas de planificación

Sobre `9f28b10c043b12dfe618d8c7f542718dbf2a3079`, se añadió una barrera de destino cerrada por defecto, una primitiva de identidad y serialización cooperante. Pruebas, reversión y límites de autorización y pesadas de despacho en [F56A.3](F2_LIVE_56A3_GUARDS.md). Ninguna operación alojada fue habilitada.

## F56A.2 — escritor interno cerrado

Sobre `0e8018f11f7e9341ccab31e098f157c9161008e7`, el escritor transaccional privado, sus pruebas aisladas y los límites de autorización se describen en [F56A.2](F2_LIVE_56A2_WRITER.md). La rama permanece local hasta verificar triggers; no hay concesiones operacionales ni instalación alojada.

## F56A.1 — base cerrada de planificación

Sobre `440e4185319a55b6c01b464661d0cf8fb3569025`, se prepara una migración aditiva de modelo y pruebas PostgreSQL 17 aisladas. El alcance, reversión y dependencias previas a habilitar escrituras están en [F56A.1](F2_LIVE_56A1_PLANNING.md). El SHA de entrega y CI se consultan en Git; no implica instalación alojada ni autorización productiva.

## GOV-SIMPLIFY-05 — adopción documental, 07/12/2026

[Acuerdo de trabajo](GOV_ADOPTION_20261207.md): gobernanza incorporada en development por PR #57 (986e9ea), y propagada sin código funcional a ramas PERSIST-07 de PR #53 (ba4d28f) y #55 (ca088fc). Candidato funcional bce7641, F2-LIVE.45A, CI 47883968252 SUCCESS. Cada desarrollador debe sincronizar su copia preservando modificaciones locales y recargar las instrucciones en el agente. Confirmación humana pendiente. No implica autorización de operaciones productivas, nuevas lecturas o despliegues.

## GOV-SIMPLIFY-04 — corte consolidado, 07/12/2026

Data decide Vercel como destino F2 y Netlify en pausa. Ver [estado](PROJECT_STATUS.md), [roadmap](ROADMAP.md) y [matriz](GOV_RESTRICTIONS_REVIEW_20261207.md). Base funcional a9f1de6 (42A, CI 47873681443 en ejecución al consultar); 97 migraciones alojadas, 90 en candidata, siete por conciliar; P06/P07 OFF. Los checkpoints siguientes conservan evidencia de sus fechas, no restricciones generales. Continuar desarrollo independiente y preparar integración persistente con contratos existentes. No autoriza activación ni despliegue. Pendiente comunicación y otras ramas GOV-SIMPLIFY-05.

## F2-LIVE.39 — revisión de jornada de evaluación, 07/12/2026

Incremento candidato sobre `7e47778`: proyección compartida de progreso e incidencias por asignación, pedido, tráiler y jornada, con trazabilidad de movimientos y capturas. Ver [checkpoint y matriz F2-LIVE.39](F2_LIVE_39_CHECKPOINT.md). Requiere CI del SHA que lo contenga; no está publicado ni habilita cierre, conciliación o persistencia productivos.

## F2-LIVE.38B — avance de pesadas de evaluación, 07/12/2026

Incremento candidato sobre `1a519cc`: comparación por asignación y pedido entre programadas, pesadas simuladas y pendientes, con referencias al historial y capturas. Ver [checkpoint F2-LIVE.38B](F2_LIVE_38B_CHECKPOINT.md). Requiere CI del SHA que lo contenga; no está publicado ni acredita stock o ejecución productiva.

## F2-LIVE.38A — historial de evaluación, 07/12/2026

Incremento candidato sobre `906018e`: historial de programación en memoria, motivo para ajustes y retiros y control de coherencia M/H. Ver [checkpoint F2-LIVE.38A](F2_LIVE_38A_CHECKPOINT.md). Requiere CI para el SHA que lo contenga; no está publicado ni habilita conciliación productiva.

## F2-LIVE.38 — protección de pesadas de evaluación, 07/12/2026

Incremento candidato sobre `cb76991`: las asignaciones con pesadas simuladas quedan protegidas frente a edición, traslado, retiro y deshacer; las no pesadas siguen editables. Ver [checkpoint F2-LIVE.38](F2_LIVE_38_CHECKPOINT.md) para pruebas y dependencias. El resultado CI debe verificarse para el SHA que contenga el cambio; no está publicado.

## F2-LIVE.37 — evaluación preoperativa publicada, 06/12/2026

El operador informó el despliegue `dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs` de `cb769917ebe6443e85a64dac6bd9b8be50d8478d`, `READY`, con CI `47726134652` aprobado y verificación pública de archivos y cabeceras. Ver [continuidad y límites F2-LIVE.37](F2_LIVE_37_CONTINUIDAD.md). `4b32538` es antecedente con defecto de alcance, no reversión automática. No repetir lecturas comerciales ni efectuar despliegues por este cierre.

## NET-09 / D3.2B.2 — draft y CI preparados, 30/11/2026

Contextos aislados sintético y conectado preparados y probados con valores ficticios; CI de rama candidata preparado, no ejecutado. **Push bloqueado:** su trigger inicia CI y no está acreditada la ausencia de auto-deploy externo; `origin` es local protegido. Ver [checkpoint](f2/NET09_D3_2B_CHECKPOINT_20261130.md) y [auditoría D3.3A](f2/NET09_D32B2_AUDITORIA_TRIGGERS_20261130.md). D3.2B.1 PG17 conserva su alcance, sin certificación alojada ni aceptación funcional integral. No push, PR, deploy ni intervención de plataformas.

## NET-09 / D3.2B.1 — pruebas locales, 30/11/2026

Estado **PARCIAL; D3.3 bloqueado**. En copia aislada, PG17 desechable reconstruyó 89→90, Auth/PostgREST y ACL/RLS focalizadas pasaron con P06/P07 cerrados; el stack de prueba se retiró. Convivencia y CSP pasaron en servidor y navegador sintéticos, no en Netlify. Persisten revisión de configuración efectiva, funciones y privacidad alojadas y aceptación funcional integral. Ver [checkpoint](f2/NET09_D3_2B_CHECKPOINT_20261130.md) y [propuesta D3.3](f2/NET09_D3_3_PROPUESTA_20261130.md). No push a `origin` local protegido, ni intervención de plataformas; pausa Data solo 30/11.

## NET-09 / D3.2B — copia local, 30/11/2026

Alternativa B autorizada; candidato parcial en copia Git independiente desde Data `55aea0dcd5d8784455a7cafaf1237f998b8be01e`, código `6cd855e1d25308bd519de90bd8b2b0957bbc735d` y ajuste de tipos de prueba `99c21a10df00125362dd78a0532e032dae94888b`. **NO-GO D3.3:** certificación de convivencia, permisos y SQL pendientes. Lint global y fixture Deno pasan; build sintético y pruebas focalizadas no acreditan hosting ni flujo funcional integral. Ver [checkpoint D3.2B](f2/NET09_D3_2B_CHECKPOINT_20261130.md) y [decisiones D3.1](f2/NET09_D3_1_DECISIONES_20261130.md). No publicar ni activar P06/P07; Data conserva su planificación. La aceptación técnica Data y delegación constan; su pausa se limita al 30/11. La conformidad funcional es interpretación comunicada por operador; aceptación integral pendiente.

Consulta el [roadmap](ROADMAP.md) y el [estado global](PROJECT_STATUS.md). Elige el frente de trabajo y revisa su rama, entorno y autorización antes de continuar.

| Frente | Handoff |
| --- | --- |
| F2 · SharePoint | [Diagnóstico delegado y condiciones del piloto conectado](handoff/F2_SHAREPOINT.md) |
| F2 · Almacén y despacho | [Recepción, HMI, stock y despacho](handoff/F2_WAREHOUSE_DISPATCH.md) |
| F2 · Permisos y RLS | [Permisos operativos, autorización y QA transaccional](handoff/F2_PERMISSIONS_RLS.md) |
| F2 · Balanzas | [Lectura, captura supervisada y recuperación](handoff/F2_SCALES.md) |

Cada frente actualiza su propio handoff. Para mantenimiento y operaciones remotas, aplica [AGENTS.md](../AGENTS.md).
# F2-LIVE.40A — preparación de entrega

Base `5da26e29db70d67cf3a75d1becccf5745765357e`, CI 47856916341. El ticket identifica como no conciliados los totales originales con incidencia. Se prepararon scripts para construir y verificar por separado el bundle conectado y la demo, y para crear posteriormente staging aislado sin tocar el existente. Procedimiento y matriz: [F2_LIVE_40A_CHECKPOINT.md](F2_LIVE_40A_CHECKPOINT.md). La elegibilidad productiva, persistencia y disponibilidad física siguen pendientes; no se ha desplegado. La publicación preoperativa continúa `cb769917` / `dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs` según evidencia del operador. El CI debe verificarse contra el SHA exacto que contenga estos cambios.
# F2-LIVE.42A — alineamiento acotado

Base `19b3022835cf119e4a0ac691c496f11d37e20461`, CI 47860487033. Se incorporó traslado explícito de asignación sin arrastre con protección de pesadas e historial, y edición desde la fila de distribución solo en la demo. Ver [F2_LIVE_42A_CHECKPOINT.md](F2_LIVE_42A_CHECKPOINT.md) para matriz y límites. .40A, su staging y la demo del operador permanecen intactos; no se ha desplegado. Confirmar el CI del SHA que contiene este cambio antes de utilizar la nueva candidata.
# F2-LIVE.43A — gobernanza y preparación de alcance

Base `a9f1de651e39ad4c186b9227e092fb0351585fc1`, CI 47873681443. Gobernanza incorporada documentalmente desde `edc41b1774f366d26f335d836222e2ab2bcc580d`. La comparación de jornada es reutilizable, pero el único día conectado permanece 01/12/2026 y la selectividad previa del detalle no está acreditada. Ver [F2_LIVE_43A_CHECKPOINT.md](F2_LIVE_43A_CHECKPOINT.md). No se han activado servicios, ampliado permisos ni publicado; verificar CI del SHA final y conservar .40A/.42A.
# F2-LIVE.44A — preparación de fuentes por jornada

Base `2ff0bb99fe759366043df7bfe3935b29fa61f341`, CI 47879848899. Roberto aceptó noviembre como inicio funcional; 01/11 está pendiente de habilitación técnica. Se preparó validación e intersección pura de rangos por fuente, sin ampliar los lectores ni conceder acceso. Detalles y siguiente integración en [F2_LIVE_44A_CHECKPOINT.md](F2_LIVE_44A_CHECKPOINT.md). No se han modificado servicios ni publicado; verificar el CI del SHA final.
# F2-LIVE.45A — preparación de integración conectada

Base `40b57b1daae2354d7bc0129ad08f35fb0244ffa6`, CI 47882117375. Codex 2 aún no entregó contrato ampliado certificado; P07 v13, stock v2 y RPC de rutas existentes no acreditan por sí solos el nuevo alcance. Pruebas sintéticas focalizadas de adaptadores existentes pasaron. El punto de integración, límites y aceptación pendiente están en [F2_LIVE_45A_CHECKPOINT.md](F2_LIVE_45A_CHECKPOINT.md). Ningún lector o fecha adicional se activó; no se modificaron servicios ni se publicó.
# F2-LIVE.46A — adaptación segura de P07

Base `f1386e51e881745ee9bc81fd9f9b2613a6e731ed`, CI 47884932234. Se recargó GOV-SIMPLIFY-01–05 y se preparó la composición P07 para exigir scope productivo explícito y rechazar modo QA. El canal permanece sin montar y sin habilitación server-side; prueba sintética y límites en [F2_LIVE_46A_CHECKPOINT.md](F2_LIVE_46A_CHECKPOINT.md). Data continúa contratos y conciliación de migraciones. No hubo despliegue ni cambios alojados.
# F2-LIVE.47A — DTO selectivo en pruebas

Base `527a93075776a1e3dfb0375bba2975cbe39266af`, CI 47913766917. El DTO candidato P07 con `authorized_order_ids` se adapta en pruebas sintéticas, sin transporte ni activación. Los identificadores tienen estado desconocido y requieren verificación individual; permisos, disponibilidad física y persistencia productiva siguen pendientes. Ver [F2_LIVE_47A_CHECKPOINT.md](F2_LIVE_47A_CHECKPOINT.md). No se realizaron lecturas comerciales ni despliegues.
# F2-LIVE.48A — recuperación de despacho

Base `33596b10f8446af24beae05420dc967b9cf718eb`, CI 47922422459. El controlador de despacho incorpora limpieza de sesión y conservación del journal ante ACK tardío; la prueba sintética recupera el recibo sin reenviar. No cancela transacciones server-side ni activa persistencia. DTO P07 paginado y protección productiva de asignaciones pesadas pendientes de Data; ver [checkpoint F2-LIVE.48A](F2_LIVE_48A_CHECKPOINT.md).
# F2-LIVE.49A — transporte selectivo condicionado

Base `0f8989d09ab8522f8f41be0ec43f6f745f338fa2`, CI 47926412297. Se integró la ruta paginada P07 detrás de bandera desactivada por defecto y la barrera de jornada existente; requiere instalación y autorización server-side antes de activación. Se conserva P06/P07 sin escrituras activas. Ver [F2_LIVE_49A_CHECKPOINT.md](F2_LIVE_49A_CHECKPOINT.md). No hubo aceptación conectada, staging ni despliegue.
# F2-LIVE.50A — programación y recuperación

El gestor preparado verifica la cadena de revisiones y rechaza respuestas inconsistentes; la recuperación del recibo de despacho sigue siendo QA. El vínculo productivo y la protección server-side de pesadas no están acreditados. Véase [checkpoint F2-LIVE.50A](F2_LIVE_50A_CHECKPOINT.md). P07/NET-09 esperan habilitación. No activar escrituras ni confundir pruebas aisladas con certificación productiva.

## F2-LIVE.51A — frontera experimental

F51A incorpora una frontera de laboratorio con identidad, permisos y destino sintéticos y pruebas PG17. No es instalación ni PRODUCTIVE: faltan contrato JWT/sesión, scopes por operación y referencia, políticas RLS, mínimos privilegios, pruebas del orden inverso de carreras e integración P06/P07. El destino T1 `routes.destination_id` aún no se expone en NET09 ni tiene mapa acreditado para Bambúes/Trapiche/Ica; no inferirlo por nombre ni filtrar ventas por geografía. Ver [laboratorio y límites](../labs/f2-live51-dispatch/README.md). Escrituras alojadas permanecen desactivadas.

## F2-LIVE.52A — frontera de pruebas y destino

Se preparó una extensión QA con permisos por operación y referencias previas/nuevas, y una prueba Auth/PostgREST en el stack desechable. La frontera sigue sin ser instalable: no hay separación PRODUCTIVE acreditada, ni conciliación con P06/P07, ni permisos reales, ni integración operativa conectada. Las primeras ejecuciones del nuevo ensayo Auth fallaron; verificar CI del SHA que incorpore la corrección y no afirmar certificación hasta que pase.

Data certificó el DTO de ruta en entorno aislado: `t1_ro_route_supply_v1`, sin instalar. `src/f2Live/routeSupplyCandidate.ts` prepara parsing desconectado por ruta y fecha; distingue los tres UUID de destino acreditados por el operador, destino desconocido, ceros, nulos y líneas truncadas. No concede permisos, no une rutas con ventas, no acredita recepción ni habilita transporte. La integración productiva necesita contrato instalado, revisión de scope y prueba individual autorizada.

### F52A — avance posterior

En `0f77468d2302f5807cabd4fafdb3ba21f5046875`, CI integral 48594495308 y fixture PG17 48594495179 SUCCESS: Auth/PostgREST desechables prueban identidad, perfil activo, recibo, replay, permisos por referencia, captura protegida, revocación y logout. En `5058f72d7efe77ad8a3c21900f3092100c810762`, fixture PG17 48595461789 y CI integral 48595461640 SUCCESS prueban ambos órdenes de carreras sintéticas de destino y revocación. Los primeros intentos Auth tuvieron fallos de fixture y fueron corregidos, sin alterar servicios alojados.

El parser de ruta preparado consume el DTO F52B solo como transformación desconectada: `destinationId` nulo u otro es desconocido, `linesHasMore` indica truncamiento y ningún valor acredita recepción o cobertura de jornada. Las funciones SQL son todavía de laboratorio QA, con política interna RLS amplia y scopes simulados; faltan conciliación con P06/P07, aislamiento real PRODUCTIVE, permisos y fuentes autorizadas, vinculación efectiva por ruta, protección y revocación transaccional de sesiones alojadas, revisión de locks/mínimos privilegios y procedimiento de migración/reversión. No montar RPC de fixture ni activar escrituras productivas.

## F53A — enlace de rutas y decisión operacional

`routeSupplyTransport.ts` prepara el RPC certificado en stack desechable `t1_ro_route_supply_v1`: desactivado por defecto, sin montaje en las vistas, ligado a sesión y cancelación. Un cambio de token o identidad, revocación o respuesta tardía invalida el resultado. La primera página truncada y los destinos desconocidos siguen sin cobertura completa ni recepción acreditada. Data informó el 10/12 que P07/NET09 aún no estaban habilitados y las concesiones de rutas estaban vencidas.

La propuesta [planificación separada de ejecución P06/P07](F2_LIVE_53A_DECISION.md) resuelve conceptualmente la diferencia entre planificar antes de llegada y reservar inventario físico. No es migración ni API instalada; PRODUCTIVE, correspondencias y autorización server-side continúan pendientes. No activar escrituras ni realizar aceptación conectada antes de la habilitación efectiva.

## F54A — planificación aislada por lote

El fixture F51/F52 incorpora guardado atómico de hasta 20 programaciones, componentes independientes, revisiones, recibos y replay por actor; pruebas de rollback, Auth/PostgREST y carreras entre jornadas se ejecutan en CI. Las vías externas y revocadores aún no comparten el protocolo de bloqueo y falta un contrato PRODUCTIVE instalable. Véase [laboratorio](../labs/f2-live51-dispatch/README.md). El cliente `src/qaPersistence/planningBatchQaTransport.ts` es exclusivo QA, desactivado por defecto y excluido del bundle conectado; ante resultado incierto conserva la necesidad de consultar el recibo antes de reintentar. La conexión productiva, fuente T1 certificada y puente a P06 siguen pendientes. No activar escrituras alojadas.

## F56A.5 — continuación

Añadida una guardia cerrada de referencias de pesadas de despacho con protección de la revisión y trazabilidad de asignaciones; no implementa captura real ni habilita escritura. PostgreSQL 18 aislado: regresiones, ambos órdenes de carrera y reversión PASS; pendiente CI PostgreSQL 17 del commit. P07 y NET-09 continúan sin concesiones vigentes; falta vínculo T2 comercial acreditado y contrato de captura física.

## F56A.6 — composición cerrada

La frontera interna compone identidad, ámbitos y guardado, y permite recuperar revisión y recibo con nueva validación. Incluye adaptador cliente sin montar para revisión y recibos, con resultado incierto ante pérdida de respuesta. Pruebas locales PG18, TypeScript, transporte sintético y build aislado pasan; verificar CI para el SHA correspondiente. No es contrato PRODUCTIVE ni cliente conectado: dependencias y pruebas pendientes en [F56A.6](F2_LIVE_56A6_COMPOSITION.md).

## F56A.7 — demo con persistencia QA montada

La demo de cuatro vistas puede guardar y recuperar una distribución ficticia y dos asignaciones en PostgreSQL local descartable mediante F56A.6; incluye selección explícita de una línea ficticia y recuperación de recibo. Capturas y ajustes siguen en memoria. P07/NET09 reales siguen cerrados; la propuesta de vinculación manual múltiple espera confirmación funcional y contrato server-side. Pruebas, límites y arranque en [F56A.7](F2_LIVE_56A7_MOUNTED_QA.md). Verificar CI del SHA final.

## F56A.8 — límites sintéticos server-side

Confirmada selección manual por operadores. La fixture montada prueba compatibilidad y límites/versiones acumulados, dos líneas y componentes Cantidad/M/H separados; la interfaz todavía permite una sola línea ficticia. Tickets/pesadas permanecen simulados en memoria. Detalles y pendientes en [F56A.8](F2_LIVE_56A8_CHECKPOINT.md); verificar CI por SHA. No activar PRODUCTIVE.

## F56A.9 — archivo de capturas QA

La demo puede archivar capturas sintéticas por separado, recuperarlas tras recargar y reconstruir listas del HMI; no hay pesada física ni ticket productivo persistido. El arranque local usa `scripts/qa/start-f56a9.ps1`. La selección múltiple/MH en UI y vínculo por asignación-origen siguen pendientes. Ver [F56A.9](F2_LIVE_56A9_CHECKPOINT.md) y CI del SHA exacto.

## F56A.10 — evaluación 14/12/2026

La candidata local incorpora dos rutas sintéticas explícitas y mantiene la atribución de cada captura simulada a su asignación. El build web de evaluación elimina el puente QA y funciona exclusivamente en memoria; no es una integración comercial ni una instalación productiva. Ver `docs/F2_LIVE_56A10_EVALUACION.md`. Conservar cb769917 publicado y F56A.9 como respaldo; no desplegar antes de revisar el paquete y autorizar la intervención.

## Lecturas conectadas — 14/12

`c5869c1` publicado y verificado; Juan confirmó siete rutas NET-09. P07 respondió 504 porque el servidor comprobaba los permisos secuencialmente; Data prepara la corrección. La siguiente candidata permite consultar el destino y las líneas de una ruta ya autorizada, sin asumir recepción ni disponibilidad. La persistencia y captura física PRODUCTIVE siguen sin contrato habilitado; las capturas QA no son movimientos reales.

## Persistencia de evaluación — candidata local

`d614674` publicado; P07 v15 está instalado. El guardado de evaluación se prepara en `supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql`, fuera de migraciones automáticas, con interfaz tras `VITE_ENABLE_F2_EVAL_PERSISTENCE` apagado por defecto. El owner propuesto es NOLOGIN/NOBYPASSRLS, usa los helpers P07 existentes y no accede directamente a sus tablas. La autorización P07 se observa según el snapshot de la sentencia: una operación ya iniciada puede terminar durante una revocación concurrente. Separa snapshots, revisiones, recibos y capturas simuladas de P06/T1; no acredita líneas, rutas, stock ni pesadas físicas. No hay scopes de evaluación concedidos ni instalación alojada. Antes de habilitar: probar el owner y Auth/PostgREST reales propuestos en CI, revisar la intervención/reversión y autorizar el scope individual acotado. Las listas de tickets siguen siendo una proyección de capturas, no tickets persistidos independientes.

## AVZ-DES-02A.4 — consumo de evaluación sintética

Candidato local en `codex/avz-pes-01`: autorización y consumo sintético atómicos para capturas ordinarias con fuente privada explícita y excesos previamente reservados; conserva saldos y trazabilidad y rechaza la salida sin cobertura. Sin inventario productivo. PostgreSQL 17: salida, fallo/rollback, replay, cierre inmutable, recarga, carreras de misma solicitud y de dos cargas por saldo, y reversiones/guardas PASS. Compilaciones integral y F2, y regresiones de orígenes/conciliación PASS. Orden, límites y requisitos de QA en [contrato DES](AVZ-DES-02A-contrato.md). Falta integración visual coordinada con Claude y fuente real acreditada; no instalar ni publicar.

## AVZ-DES-02A.5 — preparación de QA conectado

En `codex/avz-pes-01` se preparan lectura autorizada de módulos, provisión privada de fuentes de recepción sintéticas y reserva ordinaria por captura. La cobertura de tickets es un candidato separado y opcional, pendiente de confirmación funcional. PostgreSQL 17: provisión y permisos, revocación, saldo, replay, anulación, captura mixta, carrera por saldo y salida con tickets inexistentes/parciales/completos PASS. Orden, firmas, huellas y guardas en [contrato DES](AVZ-DES-02A-contrato.md). Falta coordinar la conexión del frontend de Claude y disponer de jornada, recepción y destino sintéticos autorizados; no se instaló SQL remoto ni se activó inventario.

## INT-PREFLIGHT — 22/12/2026

Consulta remota solo lectura: NO-GO por sesión compartida con planes históricos, límites de línea vencidos, falta de ámbitos concretos para pesador, ausencia de fuente sintética acreditada y diferencia entre permisos del propietario alojado y el superusuario de la fixture. La regla de tickets cubiertos quedó confirmada; se preparan guardas locales y lectura READ ONLY de cobertura. Contrato, hallazgos y secuencia en [DES](AVZ-DES-02A-contrato.md). No se instala ni activa nada; backend de reparto espera estabilización y entrega a Claude.

Comprobación adicional de compatibilidad histórica: un ticket sintético ya emitido con lista sin `closedAt` conserva ID y número, pero no permite una salida nueva; la transacción mantiene intactas las reservas. El flujo válido con listas cerradas, cobertura completa y salida volvió a pasar.

## AVZ-FUN-03 — incremento parcial local 23/12

Rama `codex/avz-fun-03-06-20261223`, base `0ed0b9d`; sin instalación ni publicación. El alcance comercial por rol/sede devuelve zonas acreditadas desde `site_commercial_zones`, sin depender de jornadas de despacho. P07 incluye listado candidato `list: site-day` por fecha/zona con incidencia agregada para zona ausente y revalidación de alcance; cobertura puede ser parcial. El frontend separa la validez de la fecha de consulta de los días de ejecución y no asigna automáticamente pedidos con zona ausente.

No constituye caída automática completa: la lectura detallada por sede ya consulta P07 sin concesión individual, pero la persistencia aún exige concesiones y falta acreditar de forma segura cada pedido verificado y resolver apertura de planificación sin concesiones diarias; `site-day` aún no está conectado al lector automático. No relajar `require_order_scopes` ni inferir sede desde `TBM_CLIENTE.ZONADEENTREGA`. La referencia comercial usa `TBR_CLIENTES.zona`; las cantidades vigentes provienen de `cantidad`, `cantidadhembra`, `cantidadmacho`. Cambios comerciales posteriores y recuperación histórica aún requieren integración. La creación transaccional de FUN-06 permanece pendiente: un `cliente` textual de pedido no acredita de manera inequívoca el ID del maestro; no generar IDs comerciales.

Pruebas locales focalizadas: `P07_SITE_DAY_PASS`, `P07_VERIFIED_READ_DATES_PASS`, `FUN03_SCOPE_PASS` (fixture sintética del rol), `F2_AUTOMATIC_ORDERS_PASS`, `F2_COMMERCIAL_SITES_PASS` y `npm run lint`. No se consultaron ni modificaron operaciones de Roberto. Antes de integrar: resolver autorización por pedido y planificación, probar cambio de sede/rol y revalidación comercial concurrente, y acordar el ámbito de búsqueda del maestro de clientes.

## AVZ-FUN-06 — búsqueda local de clientes 23/12

Roberto autorizó buscar en todo `TBM_CLIENTE`, sin inferir sede del cliente. Se prepara la función local `f2-customer-search` para consultas autenticadas por nombre/ID: contexto de sede del pesador, resultado mínimo `{id,name}`, índice Title obligatorio y resultados acotados. La sede del pedido adicional futuro debe acreditarse nuevamente contra el camión confirmado, no aceptarse del navegador. La búsqueda aislada pasó `FUN06_CUSTOMER_SEARCH_PASS`; la creación transaccional, pesadas, reservas, tickets, cierre y reparto del pedido adicional siguen pendientes. No se instaló ni publicó la función.

### Continuidad local FUN-03 / FUN-06 — punto de pausa

Candidato adicional sobre `0e577fc` y `72385c0`, sin instalar ni publicar. `20261223141000_f2_commercial_site_scope` devuelve la sede actual y sus zonas para un lector T2 autorizado sin exigir apertura logística de la fecha. P07 admite `list:site-day` y lectura individual `scope:site`: verifica fecha y zona de cabecera, identidad y detalle y revalida la sede. El listado está limitado a tres páginas Graph: devuelve `coverage:partial` sin continuación cuando se alcanza el límite; no se puede declarar completa la caída. `VITE_F2_SITE_DAY_READ` conecta localmente el adaptador al lector existente y queda apagada por defecto.

`20261223150000_f2_commercial_site_order_proof` prepara constancias de diez minutos escritas solo por servicio después de la lectura P07 y una referencia inmutable al confirmar cada asignación. `f2_eval_commercial_changes(p_day)` devuelve `revision` y `changes[]` con `assignmentId`, `orderId`, `lineId`, `state`, `original`, `current`, `originalVerifiedAt` y `currentVerifiedAt`; los estados son `unchanged`, `changed`, `verification_unavailable` y `baseline_unavailable`. Una constancia expirada permite recuperar logística previamente confirmada en la misma sede, pero no habilita lecturas comerciales heredadas ni nuevas asignaciones. El guard de planes exige constancia vigente. `f2-order-limits` solicita lectura `scope:site` y no registra límites si `logistics_proof` no es `recorded`. La consulta P07 puede devolver datos verificados con `logistics_proof:unavailable`; no autoriza planificación. La instalación conjunta de SQL y funciones, el circuito de confirmaciones antiguas y las fechas sin actor_scope requieren revisión coordinada. Los registros anteriores al candidato no reciben una referencia original inventada.

FUN-03 sigue incompleto: no hay continuación segura para jornadas de más de tres páginas, falta la apertura automática de planificación sin actor_scope/day_members manuales y falta conectar la presentación de discrepancias al frontend de Claude. El historial ya confirmado se conserva; el snapshot no reconstruye lo no registrado antes de su instalación. FUN-06 solo tiene la búsqueda autenticada del maestro en `f2-customer-search`, no un pedido adicional persistido ni su integración con pesadas, reservas, ticket, cierre y reparto. El índice `TBM_CLIENTE.Title` se exige para búsqueda por nombre y no se verificó en el destino; si no está acreditado el endpoint rechaza, sin escaneo completo.

Pruebas dirigidas locales: `FUN03_SCOPE_PASS` en PostgreSQL 17.6/Auth/PostgREST con fixture sintética de rol, `P07_SITE_DAY_PASS`, `P07_VERIFIED_READ_DATES_PASS`, `FUN03_SITE_ORDER_PORT_PASS`, `F2_ORDER_LIMITS_PASS`, `F2_AUTOMATIC_ORDERS_PASS`, `F2_COMMERCIAL_SITES_PASS`, `FUN06_CUSTOMER_SEARCH_PASS` y `npm run lint`. No se instalaron migraciones, funciones ni configuraciones remotas y no se alteraron operaciones de Roberto.

Detalle de integración: la lectura individual P07 con `scope:site` devuelve `logistics_proof:recorded|unavailable` junto al pedido. La consulta sigue siendo posible cuando falta la constancia, pero el lector advierte que no se puede planificar y `f2-order-limits` rechaza registrar límites sin constancia. SQL de ámbitos 141000 debe preceder al de constancias 150000; P07 y f2-order-limits requieren despliegue coordinado. El cambio no abre automáticamente actor_scope ni day_members y no habilita inventario, salidas ni permisos reales. No debe instalarse como paquete terminado antes de resolver la apertura de planificación, paginación de Graph y validación integrada con la interfaz de Claude.

Limitación de recuperación: el servidor conserva y puede leer la sesión confirmada con su referencia histórica, pero `SalesWorkspace.restore` todavía exige que el pedido siga asignable y que los planes cumplan los límites comerciales actuales; una reducción, anulación o línea ausente puede impedir hidratar la pantalla. La interfaz de Claude debe resolver esa recuperación con una indicación explícita y sin construir una referencia comercial inventada. No declarar FUN-03 completo hasta probarla con confirmaciones históricas.

# AVZ-DES-02A — contrato técnico parcial, pendiente de integración

La siguiente sección conserva el estado histórico de `d7daf7f`; el contrato de servidor actual y sus límites se describen al final. Los candidatos siguen sin estar autorizados para instalarse.

## Lo preparado

`src/f2Live/loadReconciliation.ts` proyecta por asignación identificada `assigned`, `loaded`, `difference = loaded - assigned` y `pending = max(assigned - loaded, 0)`; excluye anulaciones e impide duplicar capturas o cruzar pedido, línea, asignación y camión. Un resultado distinto de cero exige motivo. No interpreta pendientes como entregados. `prepareLoadClosure` arma un borrador con `driverId`, `vehicleId` T2, sede, actor, versión e instante, pero solo valida forma; ni prueba existencia, disponibilidad o autorización, ni escribe una confirmación anterior. `birdUnits` conserva número con origen `registered`, `calculated` o `unknown`; valores históricos sin marca quedan `unknown`. Son proyecciones puras, sin efectos y sin integración con la estación.

El candidato WIP `20261222120000_f2_des_ticket_identity.sql` añade módulos privados deshabilitados por defecto, contadores por sede/módulo, identificadores y recibos idempotentes. `des_allocate_ticket` es primitiva privada sin acceso de `authenticated`, `anon` ni `service_role`; no es una RPC ni concede permisos. Si la invoca el futuro servidor, el correlativo no tiene reinicio temporal; reintento con la misma solicitud devuelve el mismo identificador, un source existente no obtiene otro número y una solicitud reutilizada con otra entrada falla. La unicidad de etiqueta también evita colisiones de presentación entre combinaciones ambiguas. El formato del código, reglas de configuración y significado del identificador deben acordarse antes de integrar; el emisor debe validar y resolver los códigos efectivos desde configuración administrada, no desde valores arbitrarios del cliente. La clave de origen debe ser compuesta y verificada con titular, jornada y lista/carga inequívoca, nunca un texto de cliente confiado sin validación.

En PostgreSQL 17 UTF-8 sintético: ocho peticiones concurrentes con el mismo request, cinco con distinto request para el mismo origen, doce orígenes concurrentes, conflictos de request, módulo inexistente y conteos únicos: PASS. La reversión rechazó datos emitidos; tras retirar solo registros de la prueba sintética se revirtieron los candidatos localmente en orden inverso. No se conectó Supabase remoto. Las tablas y secuencia no son evidencia de un ticket operativo.

## Contrato que necesita Claude

- Identidades propuestas: sede y módulo configurados; vehículo `t2:<uuid>` y chofer `f2_drivers.id`; versión y actor/momento acreditados por servidor. T1 no sustituye esos IDs. F2Q-833 es placa, M1 es módulo; no se establecen como valores universales.
- Carga: confirmación logística previa reconocida sin chofer; después asociación de chofer y cierre definitivo versionados; después autorización de salida por pesador. Son tres eventos distintos. El cierre debe congelar por asignación, pedido y línea cantidades y IDs de pesadas/listas, diferencias y motivo; el saldo faltante permanece pendiente y no acredita entrega. No se modifica SharePoint.
- Cada cantidad de aves debe conservar su procedencia `registered`, `calculated` o `unknown`; nunca inferir valores ausentes. Precio/categoría debe ser una referencia acreditada con fuente y versión; VIVO y variantes no se convierten automáticamente ni la ruta de evaluación se convierte en lote.
- El identificador se reserva de forma atómica con el cierre documental y su recibo, usando un request ID estable; no duplicar capturas. Una reserva privada aislada no demuestra cierre ni autoriza salida.

## Trabajo crítico identificado en el checkpoint anterior

1. Incorporar asociación versionada y validación transaccional de chofer y vehículo T2 activos/disponibles en la sede, con bloqueo de filas en el mismo orden que MAE, identidad del actor tomada de la sesión y registros históricos inmutables. No añadir chofer a la confirmación logística.
2. Definir y controlar servidor el permiso individual del pesador y su vigencia/revocación. El permiso de confirmación actual no acredita por sí solo facultad de autorizar salida.
3. Adaptar de forma coordinada el límite de captura y de origen: el guardado `f2_eval_session_save`, `validate_origins`, `SalesWorkspace` y su recarga rechazan excesos hoy. Exigir motivo por cada diferencia y preservar límites de jabas válidas, identidad, autorizaciones, concurrencia, confirmación previa y tara. Probar anulación, carrera y relectura con los controles activados; no eliminar condiciones sin reemplazarlas.
4. Implementar en la misma transacción el cierre, las diferencias, la asociación histórica, la emisión idempotente del ticket y sus referencias; después el evento separado de autorización de salida. Acreditar categoría, lote y procedencia sin inventarlos. Establecer cómo tratar cargas sin pesadas y sobrantes entre pedidos antes de convertirlos en reglas no confirmadas.
5. Integrar el cliente visual solo tras coordinar el contrato con Claude. Probar todos los rechazos y las carreras de captura/cierre/salida/revocación, aplicación y rollback en PostgreSQL sintético y después el build completo. Los PASS de la primitiva y la proyección no certifican este flujo.

Orden futuro propuesto: PES → sede → MAE → candidato DES completo y su cliente, solo cuando esté terminado y autorizado. El SQL de numeración WIP no contiene integración, API de cierre, roles de pesador ni configuración administrable de módulos; **no instalarlo como si cerrara DES-02A**. Su rollback rechaza contadores, tickets o recibos existentes y no borra evidencia.

## Contrato de servidor preparado en DES-02A.1/.2/.3

Todos los RPC siguientes son candidatos locales `SECURITY DEFINER`, reservados a `authenticated`, con `p_day` autorizado y revisión de evaluación. La mutación exige `p_expected` (`bigint`) y `p_request` (`uuid`) estable: la misma solicitud y argumentos retorna `replayed:true`; un cambio de argumentos o una revisión distinta se rechaza. El actor se toma del JWT, no de parámetros del cliente. La sede se verifica en servidor y las respuestas son de evaluación, no despacho productivo.

- `f2_eval_t2_drivers(p_day date) -> jsonb`: lista `[{id: uuid, name: string}]` de choferes T2 activos y disponibles para la sede del actor. Exige acceso y ámbito vigentes; no consulta choferes T1.
- `f2_eval_close_load(p_day date, p_expected bigint, p_request uuid, p_truck text, p_driver uuid, p_reasons jsonb) -> jsonb`: `p_reasons` es un objeto `{assignmentId: motivo}`. Requiere confirmación previamente persistida, vehículo T2 y chofer T2 disponibles en la sede. Devuelve `{mode, revision, replayed, closure}`. `closure` contiene `code`, `trailer`, `captureIds`, `at`, `association` (`version`, `driverId`, `driverName`, `vehicleId`, `plate`, `siteId`, `siteCode`, `actorId`, `associatedAt`) y `lines[]` (`assignmentId`, `orderId`, `lineId`, `assigned`, `loaded`, `difference`, `pending`, `reason`). El faltante queda como `pending`, sin registrar entrega. La sobrecarga previa de cinco parámetros exige cantidades iguales.
- `f2_eval_emit_ticket(p_day date, p_expected bigint, p_request uuid, p_list text, p_module text) -> jsonb`: emite para una lista persistida de una sola carga. Devuelve `{mode, revision, replayed, ticket}`, con `ticketId`, `identifier`, `correlative`, `siteId`, `siteCode`, `moduleCode`, `listCode`, `trailer`, `captureIds`, `actorId`, `at`. El módulo debe estar configurado y habilitado para la sede, y la sede configurada debe coincidir con el maestro. Las capturas deben tener confirmación reconocida anterior y ninguna puede pertenecer a dos tickets de la misma sesión/jornada. La emisión no cierra la carga ni autoriza salida.
- `f2_eval_authorize_departure(p_day date, p_expected bigint, p_request uuid, p_truck text) -> jsonb`: exige cierre persistido con asociación de chofer y autorización individual vigente en `f2_eval_private.des_exit_scope`. Devuelve `{mode, revision, replayed, authorization}` con `closureCode`, `trailer`, `siteId`, `actorId`, `at`. Es distinta de emitir el ticket y de cerrar. La tabla de habilitación se instala vacía y no existe todavía una interfaz administrada para concederla; no se han cambiado permisos reales.

Los eventos guardados se recuperan de `f2_eval_session_load`: `loadClosures[]`, `issuedTickets[]` y `exitAuthorizations[]`; el parser local conserva sus campos históricos. El cliente debe guardar o conciliar cambios pendientes antes de invocar el RPC con la revisión reconocida, conservar el request ID ante respuesta incierta y recargar la revisión. Ningún RPC debe llamarse con una revisión optimista de pantalla. Nuevas capturas con `units` requieren `unitsSource` (`registered`, `calculated`, `unknown`); al superar lo asignado, la captura nueva debe incluir `excessReason` no vacío de hasta 500 caracteres.

**Límites de integración:** el tope de origen sigue vigente y bloquea capturas vinculadas que excedan su asignación de origen: falta una fuente acreditada de disponibilidad adicional para ese caso. No se ha integrado la selección de motivo de exceso ni las llamadas RPC con el frontend `1ad99d1`; la entrada física tampoco recoge todavía el motivo. La categoría de precio/lote no se congela ni acredita en el ticket de servidor. Los candidatos y las pruebas sintéticas no certifican el flujo extremo a extremo, y las nuevas tablas de módulos y habilitación del pesador requieren un procedimiento autorizado de configuración. No instalar ni habilitar hasta cerrar estos puntos y coordinar el cliente con Claude.

Orden técnico de prueba propuesto: PES → sitio → MAE → `20261222130000_f2_des_load_close.sql` → `20261222140000_f2_des_differences.sql` → `20261222120000_f2_des_ticket_identity.sql` → `20261222150000_f2_des_ticket_exit.sql`. Reversión en orden inverso: las guardas impiden borrar evidencia y dependencias; una reversión con datos requiere plan específico, no borrado de historia.

## Disponibilidad para exceso — criterio funcional posterior

El exceso sobre la asignación no acredita stock. Sin puente de disponibilidad, el servidor falla cerrado con `DES_EXCESS_AVAILABILITY_UNVERIFIED`. El candidato opcional `20261222160000_f2_des_synthetic_availability.sql` reutiliza el contrato de `t2.inventory_buckets` y `t2.inventory_receipts`; solo acepta `scope_id = SYNTHETIC_QA` y jabas. Exige una vinculación privada por sede, titular, jornada y asignación con recepción T2 y producto; una referencia de evaluación no se convierte en lote. La fuente de producción y la administración de esos vínculos siguen pendientes de validación funcional; ningún bucket `f2` productivo se puede consumir por este puente.

`f2_eval_excess_sources(p_day date,p_assignment text) -> jsonb[]` devuelve fuentes sintéticas autorizadas `{id, originRef, originId, available, version}`. `originId` identifica el origen de plan si coincide, o es `null` para una recepción alternativa. La disponibilidad es el mínimo entre el saldo físico menos reservas del bucket y el saldo no reclamado de la recepción; el servidor la vuelve a comprobar bajo bloqueo al guardar. Para una nueva captura que cruza el límite, Claude debe enviar `excessReason`, `excessSourceId` y, al cliente local, `excessSourceOriginId` con el `originId` devuelto. La reserva se registra una sola vez y se libera si se anula la captura. El cupo del origen no se incrementa artificialmente: el límite se supera solo por la cantidad reservada de recepción verificada. La selección visual y la fuente real todavía no están integradas.

En PostgreSQL 17 local se probaron recepción suficiente, cantidad no disponible, otra fuente compatible, idempotencia, anulación y liberación, rechazo de buckets productivos, mismo origen vinculado y dos actores compitiendo por el mismo saldo. Las tablas T2 de prueba se extrajeron de la migración existente; no se activó inventario productivo. Instalación sintética de prueba: PES → sitio → MAE → cierre 02A.1 → diferencias 02A.2 → puente sintético 160000; para tickets, identidad 120000 y acciones 150000 conservan sus dependencias. La reversión es inversa y se bloquea si quedan fuentes o reservas; no borrar evidencias reales para forzarla.

El candidato posterior DES-02A.4 convierte la reserva sintética en consumo físico; su conciliación con la fuente de inventario acreditada sigue pendiente. La prueba local adicional cubre exceso respaldado por recepción, emisión de ticket, cierre con motivo y autorización de salida; no certifica inventario ni operación productiva.


## DES-02A.4: consumo sintético al autorizar salida

`20261222170000_f2_des_synthetic_consumption.sql` mantiene las cinco firmas RPC anteriores. En la misma transacción de `f2_eval_authorize_departure`, valida la captura y el cierre, bloquea los buckets en orden, convierte el exceso reservado a `consumed` restando tanto físico como reservado y descuenta una sola vez el resto ordinario del físico disponible. Cada tramo conserva captura, fuente, recepción, bucket y cierre. Un fallo revierte consumo, evento y recibo; un replay recupera la respuesta previa. Tras cierre se preserva el conjunto de capturas; no se implementa reapertura ni reversión de una salida.

La parte ordinaria requiere una vinculación privada explícita en `des_synthetic_ordinary_sources`; sin ella, o sin saldo suficiente, la salida falla cerrada. Se comprueba y consume en la salida, no se reserva antes. El puente acepta solo buckets `SYNTHETIC_QA`/`JABAS`: no acredita lotes reales, origen productivo ni categorías de precio. No existe aún interfaz para crear esas vinculaciones ni fuente de producción validada. El historial conserva las referencias y las fuentes de unidades existentes; no infiere equivalencias VIVO.

Orden local propuesto, sujeto a revisión y autorización posteriores: PES `20261219100000` → sede `20261221100000` → MAE `20261221110000` → cierre `20261222130000` → diferencias `20261222140000` → identidad de ticket `20261222120000` → acciones `20261222150000` → disponibilidad sintética `20261222160000` → consumo sintético `20261222170000`. La reversión es en orden inverso; las guardas impiden retirar dependencias o evidencia. Las tablas de inventario T2 de la fixture deben existir para los dos últimos candidatos: no instalar el puente sintético como inventario productivo.

Para QA conectado todavía debe autorizarse expresamente una jornada aislada y configurarse un actor pesador individual con membresía y ámbitos de evaluación, confirmación, pedidos y sede vigentes, además de su fila acotada en `des_exit_scope` (actor, jornada, vencimiento, sin revocación). El módulo necesita `des_ticket_modules` habilitado con `site_id` y `site_code` coincidentes con la sede efectiva y el `module_code` aprobado; M1 es el código identificado, no una habilitación universal. Deben acordarse también los registros y vinculaciones sintéticas, la retención de evidencia y el procedimiento de provisión; no se han concedido permisos ni cargado datos remotos.

## DES-02A.5: preparación de QA conectado

Este apartado sustituye los límites de vinculación ordinaria descritos arriba. Los candidatos siguen locales y sin autorización de instalación. `f2_eval_ticket_modules(p_day date) -> jsonb` devuelve `[{siteId: uuid, siteCode: string, moduleCode: string}]`, ordenados por `moduleCode`; una lista vacía indica que no hay módulos habilitados coincidentes con la sede activa. El servidor exige identidad, ámbito y confirmación vigentes de la jornada, y sede común del actor y titular. No expone módulos de otra sede ni acepta un código de sede que difiera de `sites.code`. Emitir el ticket vuelve a validar el módulo. Claude puede usar `moduleCode` como valor canónico en `f2_eval_emit_ticket`; no debe generar ni elegir el correlativo.

`f2_eval_bind_synthetic_source(p_day date,p_capture text,p_source uuid) -> jsonb` devuelve `{captureId,sourceId,quantity,status:"reserved",replayed}`. Funciona exclusivamente sobre una captura confirmada persistida, su sede y asignación, y una fuente sintética previamente aprovisionada. Calcula la cantidad ordinaria como jabas de la captura menos su exceso ya reservado, comprueba el saldo físico y de recepción y reserva en el bucket bajo bloqueo; misma vinculación devuelve `replayed:true`, una fuente distinta entra en conflicto. Una anulación permitida libera la reserva. Una captura mixta conserva reservas ordinaria y excedente independientes. La reserva se solicita **después** del guardado de la captura; si falla, la pesada permanece sin cobertura y no puede salir. La vinculación visual y el tratamiento de sus rechazos deben coordinarse con Claude en `4b3ee91`.

La provisión de la fuente es una función privada, sin concesión a roles de API: `f2_eval_private.des_qa_provision_source(p_id uuid,p_owner uuid,p_day date,p_site uuid,p_assignment text,p_origin_ref text,p_plan_origin text,p_bucket uuid,p_receipt text,p_product text) -> jsonb`. Solo vincula una llegada y recepción ya existentes con bucket `SYNTHETIC_QA`, unidad `JABAS`, producto coincidente y saldo; exige referencia `QA:`, sede y asignación confirmada, y evita duplicados. No crea stock ni convierte referencias de evaluación en lotes reales. El responsable del QA debe acreditar la correspondencia sintética de producto/asignación: el plan existente no acredita por sí mismo una equivalencia de producto o categoría. No se concede a `authenticated`, `anon`, `service_role` ni `f2_eval_executor`.

Procedimiento propuesto para una jornada y destino de evaluación autorizados, aún no ejecutado:

1. Verificar la instancia, SQL efectivo, frontend compatible, respaldo y ventana; no reinstalar T2-11. Confirmar que existe un entorno aislado con contratos de llegada, recepción y bucket T2 y que permite datos `SYNTHETIC_QA`. Si no existe, detener el QA de disponibilidad; no instalar ni activar inventario productivo para suplirlo.
2. Acordar sede activa e identidades nominales de prueba. Configurar únicamente los ámbitos individuales vigentes requeridos por los contratos existentes: `actor_scope`, membresía de jornada/titular, confirmación, pedidos autorizados y sede. Al pesador que autorizará salidas, añadir `des_exit_scope(actor,day,expires_at,revoked_at=null)` con vencimiento acotado. Verificar lectura y rechazos por identidad y sede.
3. Configurar en `des_ticket_modules` solo la sede aprobada, el `site_code` efectivo y `module_code='M1'`, activo; validar la nueva lectura. Crear vehículo y chofer T2 identificables como QA y su disponibilidad en esa sede, sin reutilizar maestros T1 ni cargar registros reales.
4. Registrar mediante el mecanismo autorizado de evaluación la llegada y recepción **sintéticas**, y confirmar logísticamente una asignación de prueba. Un administrador autorizado vincula esa recepción con la asignación mediante `des_qa_provision_source` y los identificadores aprobados. La función no acredita automáticamente que el producto de una referencia comercial corresponda al producto sintético: esa correspondencia debe estar definida para la fixture.
5. Guardar las capturas, seleccionar explícitamente su fuente y ejecutar `f2_eval_bind_synthetic_source`; luego emitir tickets, cerrar con chofer y autorizar salida como pesador. Probar recarga, permisos, falta de saldo y consumo. Comprobar la cobertura de tickets cerrados y emitidos como requisito confirmado, únicamente durante el QA autorizado.
6. Conservar evidencia e IDs de QA; no eliminar registros históricos para forzar una reversión. `DES_ORDINARY_DATA_PRESENT`, `DES_CONSUMPTION_DATA_PRESENT`, `DES_AVAILABILITY_DATA_PRESENT`, `DES_ACTION_DATA_PRESENT`, `DES_TICKET_DATA_PRESENT`, `F2_MASTER_DATA_PRESENT` y `F2_MASTER_REFERENCED` pueden impedir retrocesos tras crear reservas, fuentes, tickets, permisos de salida o maestros. Preparar recuperación compatible y un plan de preservación antes de la intervención.

Secuencia propuesta, no autorizada: PES `20261219100000` → sede `20261221100000` → MAE `20261221110000` → cierre `20261222130000` → diferencias `20261222140000` → identidad `20261222120000` → acciones `20261222150000` → disponibilidad sintética `20261222160000` → consumo sintético `20261222170000` → módulos `20261222180000` → reserva ordinaria `20261222190000` → cobertura de salida `20261222200000` → lectura de cobertura `20261222210000` → listas cerradas `20261222220000` → cobertura de emisión `20261222230000`. Reversión en orden inverso, sin forzar ninguna guarda ni borrar historia.

Las huellas canónicas del árbol Git se mantienen en [el manifiesto SQL](AVZ-INT-PREFLIGHT-manifiesto.md); no usar la tabla de huellas de archivos de worktree del checkpoint anterior.
La fixture PG17 reutiliza las definiciones de tablas T2, pero no reproduce por sí sola las políticas RLS de un destino conectado. Antes de cualquier instalación o prueba conectada hay que verificar propietario de las funciones `SECURITY DEFINER`, permisos mínimos y políticas efectivas sobre buckets, llegadas y recepciones sintéticas. La validación local con el instalador sintético no acredita ese acceso; si el destino no ofrece aislamiento y acceso acotado comprobables, el QA queda bloqueado sin ampliar privilegios globales.

## INT-PREFLIGHT — contratos y dictamen, 22/12/2026

**NO-GO para instalar o ejecutar QA conectado.** La inspección remota fue de solo lectura, no implica autorización de instalación y debe repetirse antes de una ventana. En el destino existe una sola sesión compartida para la jornada propuesta, con 13 planes; Roberto está vinculado al titular Juan y el pedido 132286/línea 211367 ya tiene un plan. `session_current` está identificado por titular y jornada: los dos usuarios seleccionados leerían y escribirían la misma sesión. No es un aislamiento seguro para agregar el QA sin afectar el conjunto histórico. La alternativa debe mantener esa sesión intacta: acordar un contexto de evaluación aislado compatible con los pedidos y concesiones existentes, o un destino aislado ya autorizado. No se ha creado otro entorno ni alterado datos.

La sede Bambúes está activa y se resuelve por fallback de sede única; no hay asignaciones explícitas de `site_users`. Las concesiones de cabecera para ambos pedidos y la ruta RT-000546 de ambos usuarios están vigentes hasta 23/12 23:59 Lima. Los límites de línea almacenados para las referencias consultadas están vencidos; no se comprobó su actualización ni se renovó nada. Juan no tiene membresía de confirmación ni duty T2 observados; el ámbito individual de salida y los maestros T2 todavía no están instalados. La identidad y privilegios deben verificarse nuevamente para la ventana concreta.

Las tablas T2 de inventario existen, tienen FORCE RLS, ninguna política y solo ACL de `postgres`; no hay buckets, recepciones, demandas ni reservas. `f2_eval_executor` no tiene USAGE de T2 ni privilegios de lectura/escritura allí. `postgres` alojado tiene BYPASSRLS, pero no es superusuario y no tiene EXECUTE sobre `f2_eval_private.require_scope`, `require_order_scopes`, `confirm_allowed`, `annulled`, `day_is_shared` ni `list`; tampoco puede UPDATE `session_current` ni INSERT `receipts`. Los candidatos que crean funciones SECURITY DEFINER con ese propietario y llaman helpers privados no están acreditados con este rol. Las pruebas previas con superusuario no prueban esta topología. Diseñar propietarios, ACL/RLS y acceso sintético mínimos y probar el conjunto completo con rol administrado equivalente; no conceder privilegios globales para hacerlo funcionar.

El esquema distingue demanda (`inventory_demands`), saldos físicos/reservados de bucket y líneas de reserva por demanda. El puente sintético actual descuenta reservas físicas, pero no enlaza ni descuenta compromisos de otros pedidos que aún no estén reservados. Por tanto no acredita que un exceso esté libre de asignaciones ajenas ni evita doble contabilización entre compromisos y reservas. La relación producto/proveedor/categoría debe acreditarse expresamente; no se infiere por nombre, por otro proveedor ni por variante VIVO. No usar recepciones reales como datos QA.

### Contratos para Claude

- `f2_eval_synthetic_bindings(p_day date) -> jsonb`: `{revision, coverage:[{captureId, ordinaryQuantity, ordinarySourceId, excessQuantity, excessSourceId, status}]}`. `status` es `pending`, `covered` o `consumed`; cantidades/fuentes no acreditadas pueden ser `null` y se omiten pesadas anuladas. Devuelve todas las pesadas vigentes de la sesión autorizada; no hay parámetro adicional por pesada. No modifica ni reserva, ni toma bloqueos de fila o advisory; fue probado en transacción `READ ONLY` con propietario sintético sin superusuario. Los permisos y revocaciones se observan según el snapshot de la lectura. `revision` pertenece a la sesión: una vinculación no necesariamente incrementa esa revisión, por lo que el cliente debe refrescar esta RPC tras vincular o recuperar una respuesta incierta.
- `f2_eval_excess_sources(p_day,p_assignment)` puede listar fuentes sintéticas con saldo para **nuevas** vinculaciones ordinarias si su `originId` coincide exactamente con la pesada. No devuelve una fuente agotada por una reserva ya realizada; la lectura anterior recupera esa reserva. No autoriza incompatibilidades ni acredita saldo libre de compromisos de terceros. Una fuente de otro origen no se convierte automáticamente en alternativa para una captura con origen fijado.
- `20261222220000_f2_des_closed_ticket_lists.sql` rechaza nuevas listas sin `closedAt` válido, rechaza emitir listas históricas sin cierre y bloquea nuevas salidas si un ticket histórico no acredita lista cerrada, sin modificar su identidad. `20261222230000_f2_des_ticket_source_guard.sql` rechaza nuevos tickets que incluyan pesadas sin reserva acreditada (`DES_TICKET_SOURCE_UNCOVERED`); la pesada y lista persisten, pueden vincularse y reintentarse. La prueba sintética cubre rechazo, ausencia de número asignado, vinculación posterior, emisión y replay.
- La regla de Roberto hace obligatorio `20261222200000_f2_des_ticket_coverage_proposal.sql` en el nuevo flujo: antes de salida, todas las pesadas cargadas deben pertenecer a tickets cerrados y emitidos. El sufijo histórico `proposal` no significa que la regla siga pendiente de aprobación funcional. No instalar hasta resolver el NO-GO.

El contrato de reparto aún no está estabilizado con el frontend integrado: el maestro `f2_drivers` candidato no vincula una identidad de sesión a `driverId`, y no hay contrato acreditado que relacione ruta y paradas de reparto con el cierre y sus líneas. Las rutas `public.routes` y `drivers` observadas son de abastecimiento T1 y no deben sustituirse por T2. La recepción parcial con rechazo también requiere acordar una extensión del sobre para cantidades aceptadas y rechazadas. No crear una ruta, saldo o identidad paralela para sortear estas dependencias; AVZ-RUT-02A empieza en rama independiente tras cerrar y entregar los contratos de despacho a Claude.

## AVZ-INT-04 — resolución local del preflight, 22/12/2026

**Dictamen: GO para preparar una ventana de instalación de evaluación; NO-GO para instalar o ejecutar QA conectado hoy.**

| Bloqueo | Estado local | Falta en el destino |
|---|---|---|
| Permisos con `postgres` sin superusuario | Resuelto y certificado: funciones y tablas DES pasan a `f2_eval_executor`; sobre T2 solo ve `SYNTHETIC_QA` y solo cambia columnas de reserva; la API no gana nada | Ensayo en el destino; versión y RLS de `sites`/`site_users` |
| Recuperación y guardas de cobertura en pantalla | Resuelto: lectura `f2_eval_synthetic_bindings`, sin revinculación automática | QA conectado |
| Compromisos por fuente | Extensión mínima `20261222235000`: compromiso explícito por bucket y línea; saldo libre = físico − reservado − remanente comprometido | Cargar datos sintéticos; nada se infiere por proveedor o categoría |

Riesgo residual de permisos: `sites` no tiene RLS en el repositorio y el `UPDATE(id)` que exige `FOR SHARE` permite al ejecutor cambiar ese identificador (ninguna función lo hace; las referencias lo limitan). Aprovisionar fuentes QA con `des_qa_provision_source` requiere reabrir la ventana, ejecutar y cerrarla.

**Aislamiento QA.** Una identidad independiente basta para separar datos (la sesión es `(titular, jornada)`), con estas condiciones: titular propio en `day_members` y sus concesiones; vehículos propios (un camión cargado por otra sesión de la sede se rechaza); líneas de pedido fuera de los 13 planes (el saldo confirmado se suma entre sesiones de la jornada), o mejor otra jornada con pedidos verificados; módulo de ticket propio (correlativo por sede y módulo); buckets, fuentes y compromisos sintéticos propios. Sus camiones seguirán visibles en el estado de camiones de la sede.

La identidad **no** aísla las reglas: instalar cambia los triggers de todas las sesiones del proyecto, incluida la compartida del 01/12 (por ejemplo, una pesada en exceso sin fuente acreditada deja de guardarse aunque los indicadores DES estén apagados). Si eso no es aceptable, el destino separado mínimo es un proyecto de evaluación aparte con esta misma cadena y semillas sintéticas; requiere autorización y no se ha creado.

**Pendiente para un GO conectado:** decidir destino (compartido o separado); autorizar instalación; identidad QA con membresía, tarea T2, alcance de salida y límites de línea vigentes; maestros T2; módulo, fuentes y compromisos sintéticos.

No ejecutadas en la pila completa: `f2_des_ticket_exit`, `f2_des_excess_departure` y `f2_des_synthetic_consumption` (anteriores a las guardas nuevas, sus datos ya no son válidos con ellas), ni las pruebas de concurrencia `*.mjs`.

## AVZ-INT-04B — cierre en la versión del destino y activación, 22/12/2026

Destino leído (solo metadatos): PostgreSQL 17.6, PostgREST 14.5, `sites` con `created_at` y RLS en `sites`/`site_users`. Nada instalado ni modificado.

### Resultado

- `f2_des_hosted_topology.mjs` en `supabase/postgres:17.6.1.147`: acceso, carreras (cierre, disponibilidad, vinculación, consumo, emisión, salida, compromisos), las tres pruebas antiguas adaptadas solo en datos y la de ticket ordinario sin desactivar guardas, ventana y reversión en PASS.
- Corregido: dos compromisos simultáneos sobre el mismo saldo se aceptaban ambos (ahora se serializan sobre el `bucket`).
- Ventana: `20261222140000` deja `CREATE` sobre `public` al ejecutor hasta `20261222240000`. El instalador revierte lo aplicado y el cierre lo revoca; probado fallando en cada candidato.
- Sedes y maestros: el permiso para bloquear filas está en `created_at`; el ejecutor no tiene `UPDATE` sobre identificadores, códigos, nombres ni estado, y la política `with check(false)` rechaza toda escritura.
- `scripts/qa/desEvalStack.qa.mjs`: recorrido con Auth y PostgREST locales en PASS. Es por API; la interfaz no se probó contra ese entorno.

### Defectos del destino que no dependen de instalar DES

1. `f2_eval_session_save` (instalada) lanza `40001` ante una revisión antigua. PostgREST 14.5 lo reintenta sin fin: la petición no responde y una conexión queda en bucle (11 540 intentos en 15 s en local). `20261222236000` lo corrige devolviendo 409; la app publicada ya trata ese estado. Aplicarlo cambia el destino y requiere autorización.
2. La imagen 17.6.1.147 se cae (señal 11) con un `GRANT <rol> TO current_user` literal ejecutado por `postgres`. No volver a ejecutar en el destino `20261215231000` ni `20261215240000` (ni su reversión). Los candidatos DES usan el nombre del rol.

### Qué cambia para las sesiones existentes aun con los indicadores apagados

| Candidato | Efecto sobre la app publicada |
|---|---|
| `20261222140000` | **Rompe**: rechaza pesadas nuevas con `units` sin `unitsSource`, que es lo que envía hoy. |
| `20261219100000` | La pesada exige una confirmación de camión ya guardada. |
| `20261221100000` | La pesada exige sede del operador; cambios de sedes y miembros se serializan. |
| `20261222160000`, `20261222220000` | Exceso y listas nuevas validados; la app publicada ya envía listas cerradas. |
| `20261222236000` | 409 inmediato en lugar de petición colgada. |
| Resto | Sin efecto mientras no existan cierres, tickets ni datos `SYNTHETIC_QA`. |

Las guardas actúan sobre toda jornada, incluida la del 01/12: con lo preparado hoy, instalar cambia su comportamiento aunque no cambie sus datos.

### Activación coordinada mínima (no preparada ni autorizada)

1. Publicar la app de la rama con indicadores apagados: ya envía `unitsSource` y reconoce el 409; el servidor actual admite el campo adicional. Recargar las pestañas abiertas.
2. Para conservar el 01/12, limitar los disparadores sobre `session_current` a jornadas desde la fecha de activación (`when (new.day >= …)`), o instalar cuando esa evaluación se dé por terminada. Es decisión del responsable; no requiere otra arquitectura ni tablas.
3. Respaldo, comprobación de huellas y `node scripts/ops/f2DesInstall.mjs --apply --host <PGHOST>` con las variables `PG*` del rol `postgres`, sin usuarios activos.
4. Activar indicadores solo para las personas de QA.

Recuperación: si la instalación falla, el instalador deja el punto de partida. Después de instalada, ejecutar las reversiones en orden inverso (`20261222240000` reabre la ventana y `20261219000000` la cierra al final) y republicar la versión anterior de la app. Las reversiones se detienen si ya hay datos que protegen; no forzarlas.

### QA conectado

Disponible ya, sin costo ni servicios remotos: `node scripts/qa/desEvalStack.qa.mjs` (Docker). No hay infraestructura alojada aislada reutilizable: existe un solo proyecto y sin ramas.

Para una demostración funcional alojada haría falta, con autorización previa: un proyecto Supabase independiente (PostgreSQL 17; su costo no se consultó); registro cerrado y usuarios sintéticos; base sintética como la del guion local, candidatos DES con el instalador; una vista previa de la app apuntando a ese proyecto con los indicadores DES activos; sin secretos de T1 ni de SharePoint.


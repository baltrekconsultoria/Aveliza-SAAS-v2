# AVZ-PES-MAE-03 — contrato y preparación de integración

Estado: preparación local sobre `80ebab5a9ba1a5d79e952b4289548fcf0f9c9cea`, rama `codex/avz-pes-01`. No acredita instalación ni datos operativos. Las referencias a estado remoto y publicación se basan en el handoff AVZ-T2-12/13/14 y requieren reconfirmación de solo lectura antes de actuar.

## Contrato para el equipo de tickets

La fuente canónica de evaluación es la revisión reconocida por `f2_eval_session_load`/`f2_eval_session_save`, no el estado optimista de la pantalla. Una revisión identifica jornada, titular de sesión y versión; la sede se determina y valida en servidor, no debe aceptarse del cliente como autorización. El usuario real que guarda queda en el historial `saved_by`. Las referencias siguientes son de evaluación y no constituyen aún un documento de despacho operativo:

| Información | Origen y garantía actual | Límite para el consumidor |
|---|---|---|
| Captura | `captures[].id`, `assignmentId`, `orderId`, `lineId`, `trailer`, `crate`, `crates`, `tarePerCrate`, `gross`, `net`, `scaleId`, `capturedAt`, `source`; la captura persistida es inmutable. | Tomar captura y anulaciones de la misma revisión reconocida. `source=simulator` no acredita pesada física; `physical.stability=not_verified` tampoco certifica metrología. |
| Pedido y línea | `captures[].orderId`/`lineId` enlazan con `plans[].orderId`/`lineId` y `plans[].id=assignmentId`. | Los textos `customer` y `assignmentLabel` son etiquetas, no ID maestro de cliente ni datos comerciales congelados. Se requieren referencias verificadas y permiso vigente; una consulta actual no prueba el nombre histórico. |
| Carga y camión | `history` reconoce confirmación por referencia de camión; `trailers` ordena la salida; `trailerVehicles[trailer]` contiene ID `t2:<uuid>` cuando se seleccionó maestro T2; `loadClosures[]` tiene `code`, `trailer`, `captureIds`, `at`. | `trailer` es referencia libre y `code` local de evaluación, no identificador global de carga. Clave temporal: titular + jornada + referencia + revisión; no deducir placa de esa cadena. La placa histórica no se congela en el snapshot. |
| Lista/ticket provisional | `lists[]` tiene `code`, `customer`, `captureIds`, `closedAt`; cada captura incluida se identifica por ID. | Agrupa por nombre de cliente; no garantiza identidad única ni que todas las capturas compartan camión/carga. Los códigos se generan por jornada y sesión, no son folios globales. No usar como documento único operativo. |
| Origen | `captures[].originId` opcional enlaza con `origins[].id`; el origen conserva `assignmentId`, `routeId`, `rowId`, versión de ruta, nombre de proveedor, producto y cantidades. Una vez vinculado a captura guardada no se modifica ni retira. | El origen es un vínculo manual de evaluación: no acredita lote, recepción ni stock. Puede faltar. No convertir `routeId` ni `rowId` en `lotId` ni crear un lote por inferencia. |
| Categoría | El lector acotado de ruta puede entregar `PurchaseRow.priceCategory` numérica y el detalle actual puede mostrarla. | No se guarda en `PlanOrigin` ni en la captura; depende de que la línea T1 se vuelva a leer, sus permisos y su valor vigente. No hay mapeo confirmado entre el número y `VIVO`, `VIVO 1`, `VIVO 2`, `VIVO 3`. No reconstruir historia ni precio por aproximación. |
| Producto y proveedor | `PlanOrigin` conserva texto informado al vincular; la línea comercial aporta texto del producto de venta. | Son referencias de fuentes distintas. No inferir que coinciden ni convertir texto en IDs; `supplierId`/`productId` no están garantizados en ese origen. |
| Aves | Algunas capturas de `WeighingBoard` incluyen `bird` y `units`; los planes pueden incluir `units` por componentes. | Las capturas sin estos campos son válidas. En la UI actual `units` puede ser introducido o calculado a partir del código de aves por jaba, pero no se persiste su procedencia. No presentarlo como conteo real certificado ni sustituirlo por `crates*density`; ausencia y procedencia desconocida deben mantenerse explícitas. |
| Chofer | MAE contiene `f2_drivers` y la relación histórica `f2_driver_vehicle_assignments` con sede, inicio y fin. | No existe `driverId` T2 en confirmación/carga. La relación vigente no demuestra quién condujo una carga histórica. Seleccionar y conservar es trabajo futuro; no exigirlo ni fijarlo en la confirmación actual. |

`F2Q-833` es una placa, `M1` identifica el módulo de aves vivas. Son datos de significado funcional, no valores por defecto ni identificadores que puedan inferirse de capturas. VIVO y sus variantes son categorías de precios vinculadas a proveedor y lote: no tratarlas como producto, tipo de ave o densidad automáticamente.

**Defecto de procedencia que bloquea el uso operativo de tickets:** `SalesWorkspace` pasa actualmente a `DispatchLists` el `driver` y `plate` de la fila de abastecimiento T1; `TicketSheet` los presenta bajo «Camión» y «Chofer». No están acreditados como vehículo o chofer de reparto T2. El equipo de tickets debe corregir el origen de esos campos o dejarlos sin acreditar; no consumirlos como T2. La categoría se consulta en esa misma fila y no es histórica. Este documento no modifica el frente de tickets.

### Extensión propuesta, aún no implementada

Una futura carga debe tener identidad propia y versión, sede y jornada verificadas por servidor. El chofer podrá ser nulo al programar. Cuando corresponda, un evento transaccional con `driverId` T2 opcional, `vehicleId`, sede, actor, instante y revisión debería conservar la selección y su historial sin sustituir una asignación cerrada. Validar identidad y disponibilidad de sede bajo el mismo protocolo de concurrencia que MAE; no inferir el chofer desde una relación actualmente activa. La obligatoriedad y el evento en el que se verifica quedan para decisión funcional. El pesador autoriza salida y el chofer registra entregas/devoluciones/recolocaciones, pero esas operaciones y sus permisos no están implementados por este candidato.

Para ticket histórico faltan una fuente de lote acreditada, asociación versionada a proveedor/producto/categoría y captura de procedencia de unidades. Proponer referencias o snapshots mínimos inmutables con fuente, versión y momento, con validación servidor; conservar `null` para lo no acreditado. No modificar retrospectivamente capturas inmutables ni crear copias de pesadas: el documento debe referenciar sus IDs y una revisión reconocida. Acordar con Claude identidad de cliente, carga, folio y reglas de agrupación/versión antes de emitir documentos operativos.

## Compatibilidad con frontend publicado

El handoff identifica `eca2964` como publicado, `f2-order-limits` v2 y `VITE_F2_TRUCK_CONFIRM` apagado. La última verificación funcional remota está en ese handoff; aquí no se consultó producción.

MAE **no es inocuo con el frontend anterior**: reemplaza `f2_eval_vehicle_list` y `f2_eval_vehicle_active`. Con confirmación apagada, `eca2964` puede leer `fleet_units` T1 directamente y enviar un ID T1 nuevo como `trailerVehicles`; el trigger T2-11 llama a `f2_eval_vehicle_active`, que MAE cambia para rechazar esas referencias nuevas. Aunque los valores T1 ya guardados sin modificación se conservan, seleccionar uno nuevo puede fallar al guardar. Con confirmación encendida, la RPC de vehículos cambiaría a IDs `t2:`. No instalar MAE con usuarios activos en el cliente anterior: coordinar ventana y cliente integrado, banderas, QA y contingencia como una unidad. `VITE_F2_T2_MASTERS` y `VITE_F2_TRUCK_CONFIRM` son variables de compilación; una publicación/activación remota no está autorizada por este documento. La estación no debe habilitarse sin SQL PES/sede y acceso acreditado.

## Secuencia de instalación propuesta, no ejecutada

Precondiciones: acordar alcance y ventana sin usuarios escribiendo; identificar instancia, ejecutor, identidad y copia de seguridad/restitución; verificar por solo lectura hashes, propietario, rol y firma/cuerpo efectivos, esquema y permisos, estado de las sesiones y banderas, versión desplegada y candidatos ya instalados. T2-11 y sus dependencias deben coincidir con la versión efectiva, sin volver a instalar el candidato certificado. Verificar además trigger de orígenes y `f2_eval_crate_tares`, concesiones de jornada/lectura de pedidos y rutas, tablas `sites/site_users` y helper `public.is_admin()`; si falta o difiere algo, detenerse y reconciliar. No asumir que el nombre de un trigger prueba su cuerpo o permisos.

1. Pausar escrituras y registrar versión frontend/banderas, huellas de SQL efectivo y respaldo verificable. En cada archivo ejecutar su transacción completa con el instalador autorizado; abortar el avance ante cualquier fallo.
2. Aplicar `20261219100000_f2_evaluation_confirmed_capture.sql` (PES-02). Comprobar función `f2_eval_private.confirmed_capture_guard()` y trigger habilitado `f2_eval_y_confirmed_capture`; revisar propiedad, grants y rechazo de capturas no confirmadas en evaluación aislada.
3. Aplicar `20261221100000_f2_site_capture_lock.sql` (sede/PES-02C). Comprobar `capture_site_current`, `f2_eval_x_site_capture`, barreras de `site_users`/`sites` y sus dos triggers por sentencia; revisar resolución de sede explícita y fallback de sede única.
4. Aplicar `20261221110000_f2_independent_masters.sql` (MAE-01A). Comprobar cinco tablas T2 vacías, RLS/políticas, grants, triggers de historial/disponibilidad y `f2_eval_zz_t2_vehicle_availability`; comprobar las nuevas implementaciones y permisos de `f2_eval_vehicle_active`/`f2_eval_vehicle_list`. No crea semillas; el helper de administración y las sedes son prerrequisitos, no los instala.
5. Solo mediante autorización posterior y coordinada: entregar frontend integrado compatible con maestros T2, verificar banderas y acceder con identidades autorizadas; ejecutar QA aislado antes de permitir operaciones. Las pruebas previas de SQL local siguen siendo evidencia, no equivalen a QA remoto.

Huellas SHA-256 de archivos locales, para comparación antes de una ventana:

| Candidato | Instalación | Reversión |
|---|---|---|
| PES-02 `20261219100000` | `fc43ca50401c9b28e5233eda91ef999f4494872c390d3f254a7c7f902fac5a7a` | `55ba474b6a92b23cf1d11684e2bc000838b69bd88918dd9346e0e32ae8e9288a` |
| Sede `20261221100000` | `d0beac3ad8add3510864d8e8c539c6aea7e67663a69b87b307352155ed2fc465` | `1136ac42d2529ac847ad99223bbdfcd55e26d019976461278c30a82f62ea5e26` |
| MAE `20261221110000` | `6fc1153a0f056eb2d9073bcb181e0b966943716759b49fd5f6fe4e0835b31642` | `15c751cc85fa13f6d40cfb68b6b670147720e539fde2bd60db2d6868398971b3` |

## Reversión y punto de no reversión automática

Detener escrituras. Si no existen datos MAE ni referencias `t2:` en `session_current`, `session_history` o `receipts`, revertir en orden inverso: MAE, sede, PES; verificar que cada transacción terminó, restauró las funciones T1 esperadas y que los triggers retirados/anteriores y la aplicación coinciden. No revertir T2-11 ni Edge como parte de estos tres candidatos. Los archivos MAE y sede/PES tienen guardas de dependencias: no forzarlas.

**Tras crear cualquier maestro T2 o persistir una referencia T2, la reversión MAE puede bloquearse incluso cuando la sesión visible esté vacía**, por la historia y recibos. No borrar, truncar ni editar esas evidencias para pasar el rollback. En ese estado detener el uso y preferir recuperar el frontend compatible con el esquema instalado; cualquier migración o reversión de datos requiere un plan específico de preservación y autorización. Volver al frontend anterior con MAE todavía instalado puede reintroducir el rechazo de vehículos T1. Coordinar la recuperación del par frontend/SQL con la ventana, no asumir que simplemente apagar una bandera lo resuelve.

## QA conectado propuesto

Primero reutilizar el PostgreSQL UTF-8 de referencia y suites sintéticas existentes; los archivos `tests/f56a1` contienen `TRUNCATE`, `ALTER ... DISABLE TRIGGER` y datos sintéticos: **nunca ejecutarlos contra Supabase compartido**. Después, solo en un destino de evaluación y jornada expresamente aislados y autorizados, usar usuarios de prueba identificados, alcance por actor y pedido, miembro de jornada compartida, sede y rutas concedidas, más un administrador de prueba autorizado; no ampliar roles globales ni reutilizar registros reales sin autorización específica. La validación de pedidos usa fuentes/referencias autorizadas: si no existe una fuente sintética aislada y verificable, el QA conectado de pedidos queda bloqueado; no fabricar pedidos en SharePoint ni desactivar validadores.

Con autorización separada para crear datos de prueba y un plan de retención/reversión: alta de vehículo y chofer sintéticos y disponibilidad por sede; comprobar aislamiento respecto de T1 y denegación a no administradores; asignar un pedido de prueba permitido sin jaba ni chofer, verificar rechazo de pesaje sin confirmación, confirmar y consultar la revisión/recibo; capturar con simulador y envase de catálogo; recargar con operador y pesador compartido autorizado; probar otra sede, revocación, revisión obsoleta y confirmación incierta. Comprobar que no hay movimientos comerciales, inventario ni balanza física. Registrar IDs de prueba y evidencias saneadas. El QA crea historia inmutable y puede impedir rollback MAE; acordar de antemano su conservación y no prometer limpieza o rollback destructivo.

### Comprobaciones de catálogo propuestas (solo lectura)

Ejecutar únicamente en la instancia y con el rol autorizados, antes/después de cada etapa; comparar además `pg_get_functiondef` con el artefacto revisado y revisar propietario/RLS/grants. Un resultado de presencia no certifica equivalencia de implementación. Las consultas no modifican registros:

```sql
select n.nspname, c.relname, t.tgname, t.tgenabled,
       pg_get_triggerdef(t.oid) as definition
from pg_catalog.pg_trigger t
join pg_catalog.pg_class c on c.oid=t.tgrelid
join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where not t.tgisinternal and t.tgname in
 ('f2_eval_z_truck_confirmation','f2_eval_y_confirmed_capture',
  'f2_eval_x_site_capture','f2_eval_zz_t2_vehicle_availability',
  'f2_eval_site_admin_user_order','f2_eval_site_admin_set_order',
  'f2_eval_site_user_barrier','f2_eval_site_set_barrier',
  'f2_eval_crate_tares','session_origins')
order by n.nspname,c.relname,t.tgname;

select p.oid::regprocedure as signature, pg_get_userbyid(p.proowner) as owner,
       p.prosecdef, p.provolatile, p.proacl, pg_get_functiondef(p.oid) as definition
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where (n.nspname='f2_eval_private' and p.proname in
 ('confirmed_trucks','confirmed_capture_guard','capture_site_current',
  'capture_site_barrier','site_user_writer_barrier','site_set_writer_barrier',
  'site_admin_writer_order','t2_vehicle_availability_guard'))
 or (n.nspname='public' and p.proname in
 ('is_admin','f2_eval_actor_site','f2_eval_vehicle_active','f2_eval_vehicle_list'))
order by 1;

select n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) as owner,c.relacl
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in
 ('sites','site_users','f2_vehicles','f2_drivers','f2_vehicle_sites',
  'f2_driver_sites','f2_driver_vehicle_assignments') order by c.relname;

select schemaname,tablename,policyname,roles,cmd,qual,with_check
from pg_catalog.pg_policies where schemaname='public' and tablename in
 ('f2_vehicles','f2_drivers','f2_vehicle_sites','f2_driver_sites',
  'f2_driver_vehicle_assignments') order by tablename,policyname;
```

Antes de considerar el rollback MAE, sus guardas son la autoridad final. Con MAE instalado, comprobar además los conteos siguientes sin exponer identificadores de personas. Un conteo distinto de cero detiene la reversión MAE; cero no autoriza borrar ni prueba por sí solo que la reversión sea segura:

```sql
select (select count(*) from public.f2_vehicles) as vehicles,
       (select count(*) from public.f2_drivers) as drivers,
       (select count(*) from public.f2_driver_vehicle_assignments) as relations,
       (select count(*) from f2_eval_private.session_current s
         cross join lateral jsonb_each_text(coalesce(s.payload->'trailerVehicles','{}'::jsonb)) v
         where v.value like 't2:%') as current_refs,
       (select count(*) from f2_eval_private.session_history s
         cross join lateral jsonb_each_text(coalesce(s.payload->'trailerVehicles','{}'::jsonb)) v
         where v.value like 't2:%') as history_refs,
       (select count(*) from f2_eval_private.receipts s
         cross join lateral jsonb_each_text(coalesce(s.payload->'trailerVehicles','{}'::jsonb)) v
         where v.value like 't2:%') as receipt_refs;
```

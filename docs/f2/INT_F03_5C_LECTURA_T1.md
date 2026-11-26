# INT-F03.5C — candidata de lectura T1
> **INT-F03.5C.3 — NO-GO para primera lectura real.** La aplicación normal intentó solicitudes ajenas a T1. Los pasos para `/operacion-t2` quedan suspendidos. Se preparó una entrada T1 aislada, verificada solo offline; requiere confirmar con Data el entorno, rol, alcance y RPC alojadas y autorización específica antes de su uso conectado.

Corte Data auditado `dd4a76cf766d20a653bafd26fdb6e34164272bdc`; no es handoff. Candidata deshabilitada por defecto: solo aparece dentro de `/operacion-t2` cuando se cumplen sus gates existentes, `VITE_ENABLE_T1_PURCHASE_READ=true` y rol administrador. La fuente comprueba sesión antes y después de cada llamada, no hace fallback a fixtures y no ofrece comandos de recepción. El servidor conserva la autoridad; el control de UI no concede permisos. Standalone sigue con su fuente sintética y su build aislado.

| Archivo y operación | Fuente y campos | Permisos y condiciones en código versionado |
|---|---|---|
| `purchaseOrdersRepository.ts`: `getOperationalPurchaseOrder(id)` | RPC `purchase_order_operational_detail`: una compra, líneas, proveedor, producto, cantidades y versiones operativas/comerciales; respuesta completa del RPC, no selección mínima en servidor. | Sesión Supabase; migraciones locales documentan usuario activo y roles según RPC. Confirmar grants, lógica efectiva y alcance en entorno autorizado. |
| `routesRepository.ts`: `listRoutesOperational({purchaseOrderId,limit:20,offset:0})` | RPC `list_routes_operational`: rutas de abastecimiento, unidad, tráiler, placa, estado y versión; si `hasMore`, cobertura parcial. | Migración versionada: sesión activa y administrator/t1_programmer; verificar permisos efectivos, no ampliarlos. |
| `routesRepository.ts`: `getRouteDetail(id)` | RPC `route_detail`: detalle por ruta, líneas, cantidades asignadas y reales, densidad, fuente comercial, versión y eventos; el RPC devuelve más campos de los mostrados. | Mismo requisito documentado de sesión/rol; hasta 20 detalles por lectura. Rutas de reparto T2 no se consultan. |
| `warehouseT2ReceptionContextAdapter.ts`, `warehouseT2RouteContextAdapter.ts` | Adaptadores existentes; en este corte no preservan todos los IDs y versiones necesarios. | Se usa el tipo validado del repositorio directamente en `intF035T1Read.ts`, sin crear backend; no se afirma que los adaptadores históricos garanticen paginación completa. |

La compra se busca por ID explícito; el repositorio de lista general no filtra ni pagina y no se usa. La candidata realiza hasta 22 RPC por intento: un detalle de compra, una página de rutas y hasta 20 detalles; cada llamada va precedida y seguida de comprobación de sesión. No hay límite de líneas dentro del detalle de compra ni de cada ruta en los contratos existentes: detener la certificación si el alcance devuelto excede el autorizado. `route_detail` incluye campos adicionales, por lo que no se afirma minimización de datos en transporte. No se almacena ni registra el token. Paginación incompleta, errores de detalle y versiones ausentes/discordantes marcan parcial. Las comprobaciones no proporcionan snapshot atómico. El viaje siempre es `null`; cada línea se muestra por separado y no produce subtotal acreditado.

## Primera lectura real: procedimiento pendiente de autorización

1. Data identifica por canal seguro el proyecto/entorno autorizado y confirma que corresponde a la configuración habitual de Aveliza, sin copiar credenciales al informe. Seleccionar una compra de prueba por UUID y acordar antes el volumen máximo de líneas y los campos devueltos por los RPC completos. No se ha identificado aquí un entorno de prueba autorizado.
2. Data autoriza una identidad activa con rol administrador, sesión normal Aveliza y acceso efectivo a las tres RPC; revisar grants y RLS/políticas reales, incluidas las funciones `SECURITY DEFINER`. No usar `service_role` ni modificar permisos. Confirmar disponibilidad de las puertas P07 y de la bandera explícita `VITE_ENABLE_T1_PURCHASE_READ=true` solo para el ensayo aprobado.
3. Tras autorización específica, abrir `/operacion-t2`, introducir el UUID de prueba y pulsar una vez **Consultar compra**. El alcance máximo es una compra, una página de 20 rutas y 20 detalles (22 RPC); no consultar ventas, balanzas, escrituras o inventario. No hay filtro temporal adicional en el detalle de compra. Si se necesita otro alcance, detenerse y acordarlo antes.
4. Registrar solo evidencia saneada: versión de código, entorno aprobado, rol, hora, número de llamadas/filas, cobertura, presencia/ausencia de versiones y resultado de denegación; excluir UUID, nombres, placas, cantidades comerciales, tokens y respuestas crudas. Comprobar por separado una denegación autorizada sin ampliar alcance.
5. Detener ante sesión o rol incorrecto, permiso inesperado, respuesta de otra compra, volumen excesivo, paginación incompleta no prevista, versiones contradictorias, redirección/fuente inesperada o cualquier intento de escritura. No interpretar la prueba como GO ni como aprobación de integración.

## Dependencias

El `node_modules` del worktree apunta ahora a `../INT_F03_5C_DEPENDENCIAS/node_modules`, instalado de forma aislada desde el lock. El intento offline falló por falta de Vite 6.4.6 en caché; con autorización se ejecutó `npm ci --ignore-scripts --no-audit --no-fund`. Se verificó Vite 6.4.6, TypeScript, pruebas sintéticas, regresiones PERSIST-07 y build/navegación standalone. Los scripts de instalación se omitieron; no se certifican binarios no ejercitados. El lock y las dependencias de INT-F03.3 permanecen intactos.

## INT-F03.5C.1 — preparación para operador

Estado: sin autorización de lectura ni bandera activada. HEAD inicial de esta revisión: `933d73ba2e1aec825abf1c16709db55e48602bf2`. Dependencias aisladas: `C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\INT_F03_5C_DEPENDENCIAS\node_modules`; el `node_modules` del worktree es una unión a esa carpeta, Vite 6.4.6.

### Preview del artefacto standalone existente

`dist-qa-standalone/build-info.json`: commit de código `18fdf62a65bd`, fecha `2026-11-26T21:52:54.264Z`, buildId `b4516214-ad76-45e0-9371-79df20836892`, `dirty: false`. Es sintético y no contiene la candidata conectada. El build anterior `4fee773ccbbf` se conserva fuera del worktree en `../INT_F03_5C2_REFERENCIA_4fee`. Para visualizarlo desde el worktree `Aveliza-SAAS-v2-f2-integration-local`, sin modificar propietarios, ACL o Git global:

```powershell
$oldCount = $env:GIT_CONFIG_COUNT
$oldKey0 = $env:GIT_CONFIG_KEY_0
$oldValue0 = $env:GIT_CONFIG_VALUE_0
try {
  $env:GIT_CONFIG_COUNT = '1'
  $env:GIT_CONFIG_KEY_0 = 'safe.directory'
  $env:GIT_CONFIG_VALUE_0 = (Get-Location).Path
  .\node_modules\.bin\vite.cmd preview --config vite.qa.config.ts --host 127.0.0.1 --port 4177 --strictPort
} finally {
  $env:GIT_CONFIG_COUNT = $oldCount
  $env:GIT_CONFIG_KEY_0 = $oldKey0
  $env:GIT_CONFIG_VALUE_0 = $oldValue0
}
```

La excepción es temporal y solo para la ruta actual; no agregarla globalmente. Detener con Ctrl+C. Abrir `http://127.0.0.1:4177/`. Si la carpeta actual no es el worktree indicado, detenerse. Esta vista no permite lectura real.

### Entrypoint conectado — no ejecutar hasta autorización específica

Aplicación normal: `index.html` → `src/main.tsx` → `AppRouter`/`AuthProvider` → `App.tsx`; ruta `/operacion-t2`, pantalla `P07ProductivePage`, sección **Consulta de Compras T1 candidata**. El servidor y build conectados usan `vite.config.ts`, no `vite.qa.config.ts`. No existe aquí un artefacto conectado certificado. Vite incorpora estas variables al iniciar o construir: cambiarlas después no modifica un bundle generado.

Data debe aprobar entorno, perfil y UUID de una compra de pocas rutas y validar las definiciones alojadas. Solo tras esa autorización, configurar temporalmente `VITE_AUTH_MODE=supabase`, `VITE_QA_MODE=false`, `VITE_ENABLE_T2_PRODUCTIVE_RPC=true`, `VITE_ENABLE_T1_PURCHASE_READ=true`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` públicos del entorno aprobado. P07 exige URL exactamente `https://tvwjtuotawpamkgtiote.supabase.co` sin barra final y clave con prefijo `sb_publishable_`; si Data autoriza otro proyecto o configuración incompatible, detenerse. No usar `service_role` ni registrar claves o tokens.

Con valores públicos del canal habitual y aprobación específica, desde el worktree iniciar `.\node_modules\.bin\vite.cmd --host 127.0.0.1 --port 4174 --strictPort`, sin `--open`, y abrir `http://127.0.0.1:4174/`. Iniciar sesión mediante el formulario normal de Aveliza con las credenciales habituales, sin compartirlas. Se requiere perfil `administrator` activo para montar este panel; las RPC versionadas también contemplan `t1_programmer`, pero esta UI no lo habilita. Abrir `http://127.0.0.1:4174/operacion-t2`, introducir solo el UUID autorizado en **ID de compra T1** y pulsar una vez **Consultar compra**. No usar el catálogo P07 ni otras vistas para buscarla. El montaje no certifica permisos ni operación de los RPC P07 alojados.

Al terminar, cerrar sesión normalmente, cerrar pestaña y detener Vite con Ctrl+C. Quitar o restaurar las variables de esa sesión, especialmente `VITE_ENABLE_T1_PURCHASE_READ` y `VITE_ENABLE_T2_PRODUCTIVE_RPC`; iniciar servidores posteriores con ambas en `false` o ausentes. Un build generado con flags activos conserva esos valores y no debe publicarse ni reutilizarse: regenerar otro con flags apagados. No alterar almacenamiento de otras aplicaciones.

### Definiciones y campos versionados

Son las últimas definiciones encontradas en el árbol por nombre y helpers. No acreditan el catálogo alojado, grants, políticas ni efectos efectivos: Data debe confirmarlos. No se observan mutaciones en los cuerpos y helpers de datos revisados; esta inspección no acredita auxiliares de autorización, logging de infraestructura o versión desplegada. Las tres son `SECURITY DEFINER`, `search_path` vacío, y comprueban `auth.uid()`, usuario activo y rol `administrator` o `t1_programmer`; los grants versionados conceden EXECUTE a `authenticated`, sujeto a los controles internos. La UI exige administrador. Compra no declara `STABLE`; rutas sí.

| Firma y última definición local | Alcance y efectos observados |
|---|---|
| `public.purchase_order_operational_detail(p_purchase_order_id text) returns jsonb` — `20260819110000_driver_route_completion_simplification.sql`; helper `purchase_order_commercial_detail_core(uuid)` de `20260922204549_purchasing_companies_compatibility.sql`. | Valida UUID; lee una compra, líneas y cobertura derivada de compras y rutas, sin límite de líneas. Para `t1_programmer` oculta importes; administrador puede recibir campos financieros. Sin escritura observada. |
| `public.list_routes_operational(p_payload jsonb) returns jsonb` — `20260813222156_route_effective_capacity_rpcs.sql`. | Valida filtros, UUID, límite 1–200 y offset; aquí 20 y 0, hasta 21 para calcular `has_more`, devuelve hasta 20. Lee rutas y agrega líneas; no devuelve líneas/eventos completos. Sin escritura observada. |
| `public.route_detail(p_payload jsonb) returns jsonb` — `20261001143824_add_route_destination_eta_read_model.sql`; helper `farm_reference_summary(uuid, boolean)` de `20260818140000_farm_reference_media.sql`. | Una ruta, todas sus líneas y eventos y referencia de granja, sin paginación interna. `t1_programmer` recibe precio nulo; administrador puede recibirlo. El helper usa `false` para notas pero incluye geolocalización y metadatos de medios. Sin escritura observada. |

Campos JSON recuperados, incluidos los que no se muestran:

- **Compra:** `id`, `code`, `dispatch_date`, `supplier_id`, `supplier_code`, `supplier_name`, `purchasing_company_id`, `purchasing_company_code`, `purchasing_company_name`, `currency_code`, `operational_status`, `commercial_version`, `synced_commercial_version`, `sync_status`, `cancelled_at`, `cancellation_reason`, `created_at`, `updated_at`, `created_by`, `updated_by`, `total_crates`, `reference_total`, `item_count`, `has_routes`, `farm_id`, `farm_code`, `farm_name`, `farm_zone`, `carrier_id`, `carrier_code`, `carrier_name`, `destination`, `synchronized_at`, `synchronized_by`, `cancelled_by`. Cada `items[]`: `id`, `product_id`, `product_code`, `product_name`, `configured_min_weight`, `configured_max_weight`, `crates`, `birds_per_crate`, `requested_min_weight`, `requested_max_weight`, `price_per_kg`, `reference_amount`, `display_order`. Cada `item_coverage[]`: `purchase_order_item_id`, `ordered_crates`, `effective_covered_crates`, `pending_effective_crates`, `confirmed_assigned_crates`, `confirmed_actual_crates`, `collection_variance_crates`; además `effective_covered_crates_total`, `pending_effective_crates_total`, `confirmed_assigned_crates_total`, `confirmed_actual_crates_total`, `collection_variance_crates_total`.
- **Listado rutas:** envoltura `status`, `data.items`, `data.pagination` (`limit`, `offset`, `returned`, `has_more`) y `warnings`. Cada ruta: `id`, `code`, `status`, `version`, `route_date`, `departure_order`, `origin`, `destination`, `purchase_order_id`, `purchase_order_code`, `supplier_id`, `supplier_code`, `supplier_name`, `farm_id`, `farm_code`, `farm_name`, `farm_zone`, `carrier_id`, `carrier_code`, `carrier_name`, `driver_id`, `driver_code`, `driver_name`, `fleet_unit_id`, `fleet_unit_plate`, `fleet_unit_type`, `fleet_unit_capacity_crates`, `fleet_unit_max_payload_kg`, `trailer_id`, `trailer_plate`, `trailer_capacity_crates`, `trailer_max_payload_kg`, `effective_capacity_crates`, `effective_max_payload_kg`, `planned_load_weight_kg`, `assigned_crates_total`, `capacity_crates_exceeded`, `capacity_weight_exceeded`, `capacity_exceeded`, `created_at`, `updated_at`.
- **Detalle ruta:** envoltura `status`, `data.route`, `warnings`; los campos del listado pertinentes más `source_commercial_version`, `origin_id`, `destination_id`, `default_price_category`, `fleet_unit_code`, `trailer_code`, `observations`, `departed_origin_at`, `started_by`, `arrived_farm_at`, `arrived_farm_by`, `loading_started_at`, `loading_started_by`, `loading_completed_at`, `estimated_destination_arrival_t1_at`, `estimated_destination_arrival_driver_at`, `estimated_destination_arrival_effective_at`, `departed_farm_at`, `departed_farm_by`, `arrived_destination_at`, `completed_at`, `completed_by`, `cancelled_at`, `cancelled_by`, `cancel_reason`, `annulled_at`, `annulled_by`, `annul_reason`. `lines[]`: `id`, `purchase_order_item_id`, `product_id`, `product_code`, `product_name`, `ordered_crates`, `assigned_crates`, `actual_crates`, `birds_per_crate`, `minimum_weight_kg`, `maximum_weight_kg`, `planned_average_weight_kg`, `actual_average_weight_kg`, `price_per_kg`, `price_category`, `observations`, `display_order`, `created_at`, `updated_at`. `events[]`: `id`, `event_type`, `from_status`, `to_status`, `actor_profile_id`, `occurred_at`, `route_version`, `payload`, `created_at`. `farm_reference`: `latitude`, `longitude`, `estimated_outbound_minutes`, `estimated_return_minutes`, `outbound_distance_km`, `return_distance_km`, `notes` (vacío con `false`) y `media[]` (`id`, `media_type`, `storage_bucket`, `storage_path`, `caption`, `uploaded_by_name`, `created_at`). El `payload` de evento es abierto: Data debe confirmar su alcance.

### Presupuesto y checklist

Una acción explícita ejecuta como máximo 22 RPC de negocio: una compra, una página y hasta 20 detalles. No consulta al montarse ni al renderizarse. Un bloqueo síncrono impide doble clic y otra lectura concurrente en la misma pestaña, incluso ante remonte. Al desmontar o cambiar sesión se invalida la respuesta y se detienen las siguientes llamadas; una RPC ya enviada no es cancelada por el repositorio y puede finalizar. La aplicación no reintenta automáticamente estas lecturas; `@supabase/postgrest-js` 2.110.8 reintenta GET/HEAD/OPTIONS, estas RPC usan POST. Repetir manualmente, recargar o abrir otra pestaña inicia otro presupuesto: no hacerlo sin nueva autorización. Auth/login, `getSession`, refresco de tokens y eventos de sesión son adicionales y no forman parte de las 22 RPC; su red depende de la sesión. No pulsar controles del catálogo P07, que generarían otras RPC.

- [ ] Data aprobó entorno y definiciones alojadas, auxiliares y alcance financiero, geográfico y eventos.
- [ ] Identidad activa administrador y compra de pocas rutas autorizadas por canal seguro, sin enumeración.
- [ ] Una pestaña y un clic; registrar solo conteo de RPC de negocio y cero llamadas de mutación; no guardar cuerpos, tokens, contraseñas ni datos personales.
- [ ] Anotar resultado, cobertura, número de rutas/líneas y presencia de identidades y versiones, sin sus valores sensibles.
- [ ] Viaje y subtotal figuran no acreditados; sin recepción ni Balance.
- [ ] Detener ante límites, datos inesperados, rol/entorno incorrecto, divergencia, permiso no esperado, otra compra o mutación; avisar a Data.
- [ ] Cerrar sesión, pestaña y servidor; desactivar flags y conservar solo evidencia saneada.

## INT-F03.5C.2 — candidata estática local

El código compilado corresponde a 18fdf62a65bd936dfb22191b3867a2f3552b1618; paquete INT_F03_5C2_QA_18fdf62.zip, SHA-256 a1d0a5b93e8cc7015a614ae2dac57dfe35d12928410d552aebb3f6737db6521c. La carpeta estática y su manifiesto se encuentran fuera del worktree. No es autorización de publicación. Se verificó el recorrido local con red externa bloqueada; las cabeceras de _headers deben ser aplicadas y verificadas por el hosting en cualquier publicación futura. La lectura conectada descrita arriba sigue desactivada y requiere GO específico de Data.

## Entrada T1 aislada — preparación posterior al ensayo

La entrada local `t1-read-local.html` reutiliza Auth y repositorios existentes sin montar el shell normal, notificaciones, analítica o P07. Gate explícito: `VITE_AUTH_MODE=supabase`, `VITE_QA_MODE=false`, `VITE_ENABLE_T1_PURCHASE_READ=true`, `VITE_ENABLE_T2_PRODUCTIVE_RPC=false`, `VITE_ENABLE_WAREHOUSE_T2_PREVIEW=false`, URL del proyecto fijado y `VITE_SUPABASE_PUBLISHABLE_KEY` pública válida. Solo administrador activo accede al panel; si la cuenta indicada por Data tiene otro rol, detener y consultar, no ampliar permisos. Con la bandera T1 apagada no se monta Auth. El servidor sigue autorizando las RPC.

**No ejecutar la siguiente secuencia todavía.** Una vez que Data confirme el proyecto fijado, la cuenta y rol efectivos, la compra concreta, el alcance devuelto y las definiciones/permisos alojados, y exista autorización específica de ejecución: desde el worktree, en una sesión PowerShell temporal, proporcionar por el canal habitual `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` públicas del entorno aprobado, sin imprimirlas ni guardarlas en Git. Configurar además:

```powershell
$env:VITE_AUTH_MODE='supabase'
$env:VITE_QA_MODE='false'
$env:VITE_ENABLE_T1_PURCHASE_READ='true'
$env:VITE_ENABLE_T2_PRODUCTIVE_RPC='false'
$env:VITE_ENABLE_WAREHOUSE_T2_PREVIEW='false'
if (-not $env:VITE_SUPABASE_URL -or -not $env:VITE_SUPABASE_PUBLISHABLE_KEY) { throw 'Falta configuración pública aprobada' }
if (Test-Path -LiteralPath 'dist/t1-local') { throw 'Salida anterior presente: revisar y conservar antes de continuar' }
.\node_modules\.bin\vite.cmd build --config vite.t1-local.config.ts
if ($LASTEXITCODE -ne 0) { throw 'Build falló; no iniciar preview' }
.\node_modules\.bin\vite.cmd preview --config vite.t1-local.config.ts --host 127.0.0.1 --port 4178 --strictPort
```

Si el build falla, no iniciar preview. Usar un perfil de navegador dedicado y abrir `http://127.0.0.1:4178/t1-read-local.html`; iniciar sesión normalmente con la cuenta aprobada sin comunicar credenciales. Introducir el UUID autorizado y pulsar una sola vez **Consultar compra**. Máximo 22 RPC de negocio por intento, más Auth/perfil y preflights; el resultado no acredita viaje y no habilita recepción o Balance. No repetir, recargar ni abrir otra pestaña sin acuerdo. Detener ante permisos, datos, proyecto o volumen inesperados; registrar solo conteos y estados saneados.

Al terminar, usar **Cerrar sesión**, cerrar navegador y detener preview con Ctrl+C; quitar las variables temporales o cerrar la consola. El bundle generado conserva los valores Vite con los que se compiló: no publicarlo ni volver a servirlo; conservarlo fuera de rutas públicas o retirarlo de forma controlada antes de un build desactivado. El ZIP C.2 y NET-06 no se utilizan ni modifican. La prueba sintética no certifica servicios alojados ni la cuenta real; SP-12 NO-GO.

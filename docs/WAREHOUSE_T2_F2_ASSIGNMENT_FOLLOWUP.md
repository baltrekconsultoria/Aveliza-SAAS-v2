# Aveliza F2 · Inventario de Programación T1 y propuesta de asignación

Revisión local del código y los contratos de Programación T1 en el worktree integrado. Las capacidades y los responsables vigentes requieren confirmación del dueño de los datos de flota antes de su uso en F2.

## Inventario de Programación T1

| Área | Modelo y flujo vigentes | Referencia para F2 |
| --- | --- | --- |
| Vehículos y capacidad | `fleet_units` distingue Camión y Tracto. `trailers` identifica carretas por separado. Cada dimensión, jabas y kg, puede faltar en el catálogo. El Camión usa su propia capacidad y suma la de la carreta cuando se acopla una. El Tracto requiere carreta y toma su capacidad. La Ruta guarda los datos de las unidades y la capacidad efectiva como snapshots. | Conservar identificadores, unidad de medida y procedencia de las capacidades. Señalar la capacidad desconocida y evitar valores inferidos de los mocks o del catálogo histórico. [Flota](FLEET.md) · [Reglas de capacidad](BUSINESS_RULES.md#vehículos--capacidad-efectiva) |
| Chofer, unidad y carreta | `driver_fleet_assignments` vincula chofer, unidad, carreta opcional y transportista, con fechas de vigencia. La asignación abierta tiene `end_date IS NULL` y la base restringe la duplicidad activa por recurso. El selector de Ruta usa chofer y unidad activos, carreta activa cuando corresponda y compatibilidad de transportista del chofer. Un chofer sin transportista propio es flexible. El transportista que muestra el selector proviene de la unidad. | Reutilizar los criterios de elegibilidad una vez confirmada su aplicación a reparto T2. Usar el vínculo de flota para proponer el chofer, registrar los recursos elegidos por programación y mostrar el responsable en Detalle. El perfil de acceso a Mi Carga es un vínculo distinto de la elegibilidad. [Selector de asignaciones](../src/features/fleet/useEligibleDriverAssignments.ts) · [Flota](FLEET.md) |
| Responsables y flujo | Traslado T1 abre `AssignRouteModal` desde el Pedido de Compra para crear una Ruta con líneas, logística y recursos elegibles. Programación T1 lista y permite editar rutas programadas con `EditRouteModal`. Administrador y programador T1 planifican. El chofer asignado ejecuta y registra la carga real en Mi Carga. `routes` guarda chofer, unidad, carreta y snapshots. `route_lines` vincula las líneas del Pedido de Compra y su cobertura en jabas. | Reutilizar el patrón de responsabilidades, la distinción entre planificación y ejecución y la trazabilidad por línea. En F2 se reparten pedidos comerciales y puede haber varios pedidos y proveedores en un mismo camión. Validar quién programa el reparto y quién queda como responsable de cada carga. [Traslado T1](../src/features/routes/TrasladoT1Page.tsx) · [Programación T1](../src/App.tsx) · [Rutas y logística](ROUTES_AND_LOGISTICS.md) |
| Sobrecarga y cobertura | `preview_route_allocation` devuelve cobertura y advertencias por jabas y peso. Creación y edición de Ruta permiten continuar con confirmación explícita (`confirm_overallocation`). Las reglas de elegibilidad de flota y de conflicto de recursos operan por separado. | Reutilizar el flujo de vista previa, exceso visible y confirmación. En F2 el saldo de producto sí limita lo asignable. La capacidad nominal de transporte genera una advertencia y admite confirmación. [Modal de creación](../src/features/routes/AssignRouteModal.tsx) · [Modal de edición](../src/features/routes/EditRouteModal.tsx) · [Contrato de datos](DATABASE.md) |

## Etapa A · Asignación contextual en QA

El tablero MOCK conserva la asignación directa del pedido que cabe y abre el editor al soltar una línea. «Asignar parte» abre la elección del camión para ese pedido y luego el editor con la cantidad en blanco. Si el pedido excede la capacidad conocida, el editor muestra el exceso proyectado y permite elegir entre el saldo completo y una línea.

El registro de sesión revalida el saldo del pedido y la carga del camión al confirmar. Un exceso exige marcar «Acepto la sobrecarga» y pulsar «Confirmar asignación». Cambiar la cantidad, la opción o la carga proyectada invalida la aceptación anterior. Cada confirmación aplica el conjunto de líneas en una operación. Cancelar conserva saldos y cargas, y «Deshacer asignación» revierte la última operación completa.

Los camiones, choferes y capacidades siguen siendo los fixtures identificados como QA. Si falta la equivalencia aves/jaba, el editor informa el dato faltante y conserva el saldo. [Tablero compartido](../src/features/warehouseT2/WarehouseT2SharedDispatchBoard.tsx) · [Registro de asignaciones](../src/features/warehouseT2/warehouseT2BoardLedger.ts) · [Fixtures](../src/features/warehouseT2/warehouseT2DispatchBoardModel.ts)

## B1 · Proyección de demanda QA

`projectWarehouseT2Dispatch` recibe una proyección comercial existente y un conjunto de correspondencias con origen, espacio de nombres, revisión y evidencia. El proveedor se resuelve por literal exacto en ese origen. Producto, variante, sexo, unidad por cantidad, factor y base de demanda usan pedido y línea exactos, con cotejo de las etiquetas originales. Dos correspondencias aplicables se muestran como ambiguas. Un dato o evidencia ausente se muestra como no acreditado. Una variante acreditada con `null` indica que el producto carece de variante.

La proyección conserva las seis cantidades comerciales, sus nombres internos y la unidad literal. `components` expone solo la base acreditada de cada familia, que puede ser total, Hembra, Macho o una partición acreditada en la misma unidad. Si hay partición, exige que las cantidades concilien con el total informado y conserva ese total como observación. Una cantidad cero se conserva como cero. Un factor ausente se conserva como `null`. El cálculo de jabas equivalentes y la unión con disponibilidad quedan fuera de B1. [Proyección](../src/features/warehouseT2/warehouseT2DispatchProjection.ts) · [Pruebas MOCK](../src/features/warehouseT2/warehouseT2DispatchProjection.qa.ts)

## B2 · Ledger MOCK de disponibilidad compartida

El ledger admite una proyección B1 de origen MOCK y dos colecciones independientes de fixtures, una de disponibilidades iniciales y otra de correspondencias explícitas. Incluye solo componentes Confirmado elegibles y acreditados. La clave de demanda conserva espacio de nombres, pedido, línea y campo de B1. La correspondencia apunta a un saldo por ámbito e ID y exige proveedor, producto, variante y unidad nativa exactos. La pertenencia al mismo saldo se establece con la correspondencia explícita. La cobertura de Compras T1 queda como contexto.

La vista distingue positivo, cero, desconocido y sin correspondencia. La previsualización es de solo lectura y permite descartar el borrador sin tocar los saldos. Confirmar sobre el estado más reciente valida la revisión de origen, la versión del pendiente y del saldo, la cantidad completa de cada línea y la suma por saldo compartido. Un cambio de versión exige revisar la propuesta aunque todavía alcance el saldo. Un rechazo conserva las cantidades solicitadas y deja intactos los saldos.

La clave idempotente conserva el primer resultado, aceptado o rechazado, de cada solicitud. Un reintento con las mismas líneas devuelve ese resultado aunque haya cambiado su orden. La reversión libera las cantidades de la reserva una sola vez y avanza ambas versiones. Un reintento de la solicitud original después de revertir devuelve el resultado histórico sin volver a reservar. La sesión MOCK usa enteros seguros en la unidad nativa. La precisión decimal, el corte y ámbito del saldo real, los efectos posteriores al despacho y la elegibilidad de flota requieren validación funcional. La sobrecarga sigue fuera de este ledger. [Núcleo B2](../src/features/warehouseT2/warehouseT2SharedAvailabilityLedger.ts) · [Pruebas MOCK](../src/features/warehouseT2/warehouseT2SharedAvailabilityLedger.qa.ts)

## B3-A · Editor experimental MOCK

La pestaña de despacho del standalone experimental ofrece «Asignación parcial experimental · MOCK». La selección usa pedidos, líneas y camiones exclusivos del prototipo. B1 provee identidad, clasificación, unidad y evidencia. B2 es la única fuente de pendientes, disponibilidad y reservas. El editor conserva solo el borrador, las versiones que vio el operador y el ID de camión por recibo confirmado. La carga se calcula con las reservas activas de B2. Colapsar el editor conserva la sesión mientras la pestaña permanezca montada. Salir de la pestaña o recargar reinicia la simulación.

Las correspondencias ambiguas, el saldo sin acreditar y la equivalencia necesaria que falte bloquean la confirmación como política provisional QA. Los escenarios de jabas nativas conservan esa unidad y los escenarios UND con equivalencia usan el factor acreditado de su fixture exclusivamente para la vista de capacidad. La sobrecarga calculada requiere aceptación explícita y nunca amplía el saldo. «Simular reserva de otro pedido» cambia la versión del saldo compartido mediante B2. «Revisar saldos» conserva la cantidad solicitada y reinicia la aceptación de sobrecarga.

La compilación se activa con `QA_DISPATCH_EXPERIMENT=1` y usa `dist/dispatch-b3a-enabled`. El standalone estándar y el montaje hardware conservan el flujo previo. El script de navegador usa el mismo indicador para comprobar si el control debe estar presente. [Editor](../src/qaDemo/WarehouseT2DispatchExperiment.tsx) · [Pruebas del modelo](../src/qaDemo/dispatchExperiment.qa.ts) · [Prueba Chrome](../scripts/qa/dispatch-touch-browser.qa.mjs)

### Revisión local de B3-A en Windows 11

Abrir dos terminales PowerShell, una por modalidad. Ejecutar este bloque común en ambas. La excepción de Git es de sesión y se limita al worktree indicado. En este equipo fue necesaria al ejecutar el preview con una cuenta distinta de la propietaria del worktree.

```powershell
Set-Location -LiteralPath 'C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\Aveliza-SAAS-v2-r7-integrated-qa'
$env:GIT_CONFIG_COUNT = '1'
$env:GIT_CONFIG_KEY_0 = 'safe.directory'
$env:GIT_CONFIG_VALUE_0 = (Get-Location).Path.Replace('\','/')
```

En la primera terminal, compilar y servir el QA estándar en **http://127.0.0.1:4183/**.

```powershell
Remove-Item Env:QA_DISPATCH_EXPERIMENT -ErrorAction SilentlyContinue
npm.cmd exec -- vite build --configLoader runner --config vite.qa.config.ts --outDir dist/dispatch-b3a-disabled
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación QA estándar' }
npm.cmd run preview -- --config vite.qa.config.ts --configLoader runner --host 127.0.0.1 --port 4183 --strictPort --outDir dist/dispatch-b3a-disabled
```

En la segunda terminal, compilar y servir B3-A en **http://127.0.0.1:4184/**.

```powershell
$env:QA_DISPATCH_EXPERIMENT = '1'
npm.cmd exec -- vite build --configLoader runner --config vite.qa.config.ts
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación QA experimental' }
npm.cmd run preview -- --config vite.qa.config.ts --configLoader runner --host 127.0.0.1 --port 4184 --strictPort --outDir dist/dispatch-b3a-enabled
```

Alternar cambiando de URL. En el experimental, abrir **Tablero de despacho** y bajar a **Asignación parcial experimental · MOCK**. En el estándar, ese control está ausente. Pulsar **Ctrl+C** en cada terminal para detener el servidor. Si PowerShell muestra «¿Desea terminar el trabajo por lotes (S/N)?», responder **S** y pulsar **Enter**. Cerrar la terminal descarta las variables de sesión. En B3-A, cambiar a **Hoja de despacho QA** y volver al tablero reinicia la simulación experimental y conserva las asignaciones de etapa A. Recargar reinicia toda la sesión QA. Colapsar el editor conserva su estado.

### Guion funcional MOCK

1. Elegir **B3-MOCK-01 · Gallina Roja**, línea **Total**, camión **B3-CAMIÓN-02**. Mostrar proveedor, producto, variante y unidad **JABAS**. Confirmar **2**. El pendiente y el saldo compartido pasan de **6 a 4**. Deshacer para volver a **6**.
2. En el mismo pedido, elegir **B3-CAMIÓN-01** y solicitar **4**. Verificar el aviso de **1 jaba equivalente** sobre la capacidad de **3**. Marcar «Acepto la sobrecarga experimental» y confirmar. Quedan **2 JABAS** disponibles.
3. Elegir **B3-MOCK-02** y solicitar **4**. La vista muestra saldo insuficiente y conserva el **4**. Cancelar el borrador y deshacer la reserva de **B3-MOCK-01** para recuperar **6 JABAS**. En Gallina Roja, la vista de origen mantiene **Total 6** y **Hembra 6** con **un solo componente**.
4. Elegir **B3-MOCK-03 · Pollo**. Mostrar **Total 9**, **Hembra 4** y **Macho 5** con **dos componentes**. En modo táctil, elegir **Hembra** en **B3-CAMIÓN-02**, marcar **2** en el teclado y confirmar. Hembra queda en **2 UND** y Macho conserva **5 UND**. Deshacer restaura el pendiente de Hembra a **4 UND**.
5. Para mostrar un cambio de versión, abrir un borrador sobre **B3-MOCK-02** y pulsar «Simular reserva de otro pedido». El saldo pasa de **6 a 5**, se conserva la cantidad digitada y se exige «Revisar saldos» antes de confirmar.

### Evidencia de aislamiento y regresión

- El JavaScript del build estándar excluye el editor, el modelo y los fixtures B3-A. El experimental incluye esos módulos y la auditoría de ambos excluye AppRouter, Supabase, Graph, SharePoint, RPC y repositorios. Ambos previews deben exponer `/` y `/build-info.json` por loopback, con identificadores de compilación distintos.
- La prueba Chrome verifica el filtro Norte/Centro/Sur y las asignaciones de etapa A en ambas compilaciones. En la experimental compara Pedido y Camión antes y después de operar B3-A, verifica que el cambio de pestaña conserva la carga A, y comprueba el reinicio tras recargar. Los requests observados son GET del mismo origen local. Después de confirmar una reserva quedan vacíos Local Storage, Session Storage, IndexedDB, Cache Storage, registros de service worker y cookies.
- Las reservas solo existen en el reducer en memoria. Los IDs de pedido y camión son exclusivos de B3-A, la inicialización de B2 requiere origen MOCK y el editor usa sus recibos para mostrar reservas. La revisión de llamadas e imports encontró que ningún consumidor de etapa A o del montaje hardware recibe ese estado y que el prototipo carece de exportación o envío hacia una asignación operativa.
- `node src/qaDemo/captureEquivalence.qa.ts` devuelve código **1** con `preview QA diverges in capture`. La misma prueba ejecutada sobre copias de los tres archivos exactos de `e070168` devuelve **1** con la misma diferencia. La captura standalone ya sale al recibir `hardwareReadOnly` o una lectura con `source === "hardware"`. La página comparada carece de esa guarda y el test exige igualdad textual. La comprobación de cierre conserva esta lógica.

Los registros y capturas de esta revisión se guardan localmente en `dist/dispatch-b3a-review`. Esa carpeta está ignorada por Git.

## Etapa B · Diseño restante

Confirmar qué fuente de T1 puede suministrar la flota y el chofer para reparto T2, qué capacidades en jabas y kg están acreditadas, qué hacer cuando falte una equivalencia y qué fuente determina la disponibilidad comercial. En QA, el saldo disponible corresponde al pedido simulado.

1. **Pedido completo.** Al soltar un pedido, evaluar todas sus líneas pendientes contra el producto disponible y la capacidad conocida. Si cabe y hay saldo suficiente, confirmar en una sola operación. Si excede la capacidad o solo hay producto para una parte, abrir el editor con el desglose y el motivo correspondiente. Si el dato de capacidad falta, mostrarlo como desconocido y proponer revisión en el editor, con posibilidad de confirmar si hay producto.
2. **Editor parcial.** Abrir al soltar una línea, al elegir «Asignar parte» o cuando falle la prevalidación del pedido completo. Mostrar saldo, selección y unidad por línea con proveedor, producto y clasificación Macho, Hembra o gallinas. Conservar la unidad de origen y convertir aves y jabas solo si se tiene un factor acreditado para esa línea. Usar la disponibilidad de la unidad y del producto aplicables, sin compensar con saldo de otro proveedor o producto.
3. **Sobrecarga.** Mostrar capacidad, carga proyectada y exceso en las dimensiones con datos acreditados. Ofrecer ajustar, dividir o confirmar de todos modos cuando el producto está disponible. Si cambian la cantidad o el camión, recalcular la advertencia. Mostrar explícitamente las dimensiones sin datos.
4. **Consistencia.** Confirmar en una única operación con revalidación del saldo y del recurso elegido. Si cambió el saldo, actualizar el editor y conservar el borrador cuando siga siendo aplicable. En la futura persistencia, asegurar consistencia ante edición simultánea y reintentos e identificar al operador y al responsable asignado. Resolver primero la fuente de disponibilidad de producto, el catálogo vigente de reparto y las reglas T2 de elegibilidad.

### Criterios de aceptación para el flujo completo

- Un pedido con saldo y capacidad suficiente se asigna completo al soltarlo. Se actualizan pedido, camión y Detalle con la misma operación.
- Soltar una línea, elegir «Asignar parte» o soltar un pedido que excede la capacidad abre el editor. Cancelar conserva los saldos y las asignaciones.
- Se puede asignar y repartir entre camiones por proveedor, Macho/Hembra y gallinas. Dos líneas con el mismo producto mantienen sus saldos independientes. Una cantidad superior al saldo actualizado se rechaza sin aplicar cambios parciales.
- Con producto disponible, un exceso de jabas o kg muestra la diferencia y permite confirmar. Una capacidad desconocida se identifica como tal y admite revisión y confirmación. Una densidad sin acreditar conserva la unidad de origen.
- El camión y su responsable se identifican desde los datos vigentes aprobados. Las asignaciones conservan su referencia histórica si cambia la composición de la flota.
- Cambiar de zona, limpiar el filtro y reordenar conservan las asignaciones. La prueba usa datos MOCK e incluye asignaciones completas, parciales, cancelación y deshacer.

## Alcance SharePoint

Data autorizó continuar con datos MOCK sin crear la lista QA. El diagnóstico técnico y el snapshot documental del esquema quedan en el corte SharePoint para revisión separada.

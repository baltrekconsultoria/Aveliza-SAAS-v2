# F56B — Solicitud de intervención agrupada (15/12/2026)

Estado 15/12 ~10:55 Lima: **persistencia instalada; alcance y concesiones comerciales pendientes**. Sin IDs ni datos comerciales; los artefactos con identificadores están en `AVELIZA_PRIVATE`.

## Verificado hoy

- Frontend `8ec0b82` (CI 49571924915); Data `12edaa2`. El candidato `supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql` no cambia: se reutiliza su CI.
- Preflight de solo lectura por Supabase MCP, identidad `postgres` (rolcreaterole, sin superusuario), 10:42 Lima: nombres de rol, esquema y las tres RPC disponibles; `GRANT OPTION` sobre `public`, `persist07_sales_api` y los dos helpers P07. El candidato exige que el instalador administre el rol creado; el propio script lo comprueba y aborta.
- La persistencia se activa solo con `VITE_ENABLE_F2_EVAL_PERSISTENCE=true` en la compilación (sin cambio de código). La jornada permitida en UI es 2026-12-01.
- El candidato **no** crea alcance por actor/jornada: hay que insertarlo (paso 3).

## Autorizaciones que se necesitan (una sola decisión del responsable)

1. **Renovación NET09**: 7 pares históricos 01/12, identidad individual `net09_viewer`, solo lectura.
2. **Renovación P07**: 270 cabeceras 01/12 (cobertura parcial, sin corte común), solo lectura, sin revocados.
3. **Instalación de persistencia de evaluación**: candidato en una transacción + alcance individual/día 2026-12-01.
4. Vigencia máxima 24 h desde activación. Ejecutor: quien Alexis designe. Sin worker P07, compras v2, stock global ni escrituras T2/SharePoint.

## Secuencia (cada fuente por separado; ante resultado incierto, consultar estado antes de reintentar)

1. Revalidar ETags P07 (`labs/f56b/Test-P07Freshness.ps1`) y los 7 pares NET09; before-image y reversión en `AVELIZA_PRIVATE` (`prepare-cli.mjs`, `cli-plan.mjs`). Dry-run, luego grant NET09 y grant P07.
2. Repetir el SQL de preflight `F56B_PREFLIGHT_INSTALADOR_QA.sql` con el mismo transporte e identidad del paso 3.
3. `psql -1 -f` (o equivalente transaccional) del candidato; luego `f56b-eval-scope-grant-20261215.sql` con actor y vigencia ≤ la de P07.
4. Postflight: tres RPC con `EXECUTE` solo para `authenticated`; esquema `f2_eval_private` sin acceso de clientes; prueba con JWT real: load → save → receipt y denegación tras cierre de alcance.
5. Frontend: variable en Vercel + redespliegue; prueba técnica breve.

## Reversión

Cierre inmediato: `f56b-eval-scope-close-20261215.sql` y revocación de las concesiones P07/NET09 por las reversiones privadas; la UI vuelve a cerrar al apagar la variable. No se borran registros de evaluación. El retiro de funciones/esquema se prepara aparte, solo tras exportar los datos y con autorización expresa.

## Resultado de la intervención (15/12/2026, Supabase MCP, `postgres`)

- Autorización expresa del responsable de la entrega para instalar `8ec0b82` por la vía MCP ya acreditada; preflight previo satisfactorio.
- Candidato `20261214210028` instalado en una sola sentencia transaccional, sin error. Verificado: `f2_eval_executor` NOLOGIN, sin BYPASSRLS ni superusuario, sin CREATE en `public`; tres RPC propiedad del owner con EXECUTE solo para `authenticated` (no `anon`/`public`); cuatro tablas privadas con RLS y sin acceso de clientes; `authenticated` sin USAGE sobre `f2_eval_private`; 0 alcances.
- No se usó `apply_migration`: la historia de migraciones alojada (99) no cambia; el objeto se aplicó manualmente como candidato.
- P07: 270 concesiones del 01/12, todas vencidas (14:44 UTC), 0 vigentes. La renovación exige recibo de frescura Graph (`labs/f56b/Test-P07Freshness.ps1`, sesión delegada Data BI de Juan), que no se generó. Sin él las RPC deniegan.
- Alcance individual de evaluación (actor/jornada 2026-12-01): **no insertado**; se crea al renovar P07, con vigencia no mayor que la de P07.
- Frontend: paquete con `VITE_ENABLE_F2_EVAL_PERSISTENCE=true` preparado en `F2-LIVE-VERCEL`; **no desplegado**.

## Habilitación (15/12/2026 ~11:10 Lima)

- Recibo de frescura P07 nuevo (270/270 sin cambios, cobertura `unverified`) vinculado por SHA al manifiesto aprobado.
- **P07**: renovadas exclusivamente las 270 concesiones existentes del 01/12 (no revocadas, mismo actor, vencimiento previo exacto). Sin altas ni duplicados. Comprobación en la base bajo locks: 270 filas, huella MD5 del manifiesto aprobado, ninguna revocada. Vigencia hasta 16/12 15:00 UTC (≤24 h). SQL compacto equivalente a la plantilla `renew`, no el SQL vencido; before-image: vencimiento único previo.
- **NET09**: renovados los 7 pares históricos del 01/12 (huella verificada, ruta/compra coinciden, sin revocados), misma vigencia.
- **Alcance de evaluación**: una fila actor/jornada 01/12 con la misma vigencia, insertada con la ADMIN OPTION del instalador de forma transitoria; membresía restablecida a `inherit false, set false`.
- **Frontend**: `093af97a` (código idéntico a `8ec0b82`) con `VITE_ENABLE_F2_EVAL_PERSISTENCE=true`, `dpl_HdkHvVxygU1gxAWLNQ4W2jZdq7CW` READY, producción; verificación pública por hashes, CSP y rutas restringidas PASS. Reversión: `vercel rollback dpl_8vBFin26LxFneGZLcRuoRo97hkkc` (versión sin persistencia).
- Vigencia hasta 23/12 23:59 Lima: propuesta de Data, **no aplicada** hasta confirmación.
- Pendiente: prueba de guardado/recuperación/recibo desde la aplicación con la sesión de Juan.

## Recorrido E2E de evaluación (15/12/2026, `2760297`, CI 49590712491 SUCCESS)

Ya existían: lectura de pedidos verificados, asignación manual por tráiler con M/H, historial, ajustes, pesadas simuladas con progreso, tickets simulados por asignación y guardado/recuperación. Se añadió lo que faltaba conectar:

- **Orígenes manuales múltiples** por asignación (`PlanOriginsEditor`, `planOrigins.ts`): líneas de ruta T1 con jabas y M/H por origen; suma ≤ asignación (jabas, M, H) y ≤ jabas previstas de la línea; la ruta debe verificarse como destino Bambúes (Ica/Trapiche o destino no acreditado se rechazan; cancelada/anulada y cambio de versión también).
- **Pesada ↔ asignación ↔ origen**: cada captura simulada guarda `originId`/`originLabel` (obligatorio elegir si hay varios; tope por origen) y se lista por origen; la captura sigue siendo `simulator`, inmutable en servidor.
- **Persistencia**: los orígenes viajan en la clave `origins` de la sesión (servidor no la valida; el vínculo de capturas sí es inmutable). Restauración estricta y falla cerrada.
- Tickets: continúan siendo vista derivada de las capturas persistidas; no hay numeración ni impresión oficial.
- Pruebas: `planOrigins.qa.ts`, QA montadas de persistencia y espacio de trabajo, `tsc`. Deploy `avelizafase2.vercel.app` verificado por hashes; reversión al `dpl_HdkHvVxygU1gxAWLNQ4W2jZdq7CW`.
- Fuera de alcance: balanzas físicas, movimientos físicos, escrituras T1/SharePoint, compras v2.

## Cierre funcional (15/12/2026, `626fc20`, CI 49594898292 SUCCESS)

- **Validación de orígenes en servidor**: candidato aditivo `20261215170000_f2_evaluation_origin_validation.sql` (trigger `BEFORE INSERT/UPDATE` sobre `session_current`; `save/load/receipt` intactos). Rechaza forma inválida, asignación inexistente, excesos de jabas/M/H por asignación, más de 8 orígenes, capturas con origen inexistente o de otra asignación, exceso por origen y cambio o retiro de un origen ya vinculado a una captura. Probado en PG17 (CI). Aplicado en el entorno alojado el 15/12 con el mismo procedimiento transitorio del instalador; membresía restablecida; sin EXECUTE para clientes. No acredita destino, recepción ni stock de la ruta: el destino Bambúes se verifica en cliente por lectura de ruta.
- **Compras consolidadas**: vista Compras ahora usa `PurchaseBalanceConnected` (RPC candidata `t1_ro_purchase_items_by_date_candidate`, ya existente) solo para la jornada 01/12; cobertura parcial, sin recepción ni asignación global.
- **Tickets**: sin cambios; vista derivada de las capturas persistidas (se recuperan al restaurar). Sin numeración ni impresión oficial: no figuran en el alcance acordado.
- **Balanzas**: existen `SimulatorScaleProvider`, `LocalTcpReadonlyScaleProvider` (lectura TCP de solo lectura) y build `build:qa-hardware`; la app integrada solo usa el simulador y el servidor solo acepta capturas `simulator`. La captura física queda cerrada hasta laboratorio Windows, autorización y plan de reversión (ver `docs/handoff/F2_SCALES.md`).
- Deploy `avelizafase2.vercel.app` con `626fc20`, verificación pública por hashes PASS. Reversión: `dpl_HdkHvVxygU1gxAWLNQ4W2jZdq7CW` (persistencia sin orígenes) o el trigger se retira sin tocar datos.

## Cierre y custodia

Cierre del alcance: marcar la fila de `f2_eval_private.actor_scope` como revocada (SQL privado). Desactivación del frontend: redespliegue con la variable en `false` o rollback Vercel. `session_history` conserva cada revisión; no hay desinstalador.

## Límites

Persistencia solo de evaluación; revocación según snapshot de sentencia (una operación en curso puede concluir). No certifica operación productiva, pesadas físicas ni vínculo comercial por línea.

## Recorrido de pesaje: prerrequisitos (25f59aa)

- Prueba del recorrido real (`scripts/qa/f2WeighingFlow.qa.mjs`, en CI): tráiler, pedido, asignación, Pesadas, captura simulada, guardar y recuperar. Con una asignación creada el Modo Pesaje la muestra y conserva el estado entre vistas; no se halló pérdida de estado. El caso reportado (cero asignaciones guardadas) corresponde a no haber confirmado una asignación.
- Interfaz: Pesadas explica los prerrequisitos (asignación, selección, lecturas simuladas); Asignación de pedidos muestra los pasos y un acceso a Pesadas.
- Defecto corregido: tras renovar el token la revisión se perdía y «Consultar» solo funcionaba con sesión vacía, por lo que no se podía guardar con cambios sin guardar. Ahora «Consultar revisión» no sustituye la sesión en memoria y habilita Guardar.
- Restricción Bambúes: sigue verificándose solo en cliente; el trigger del servidor no puede leer rutas T1 sin ampliar permisos, por lo que no se añadió.
- Pedidos M/H: una línea con Macho y Hembra informados (enteros, suma > 0), unidad JABAS y Cantidad general 0 o no informada es asignable manualmente, hasta M+H jabas y con tope M/H por componente. Si la asignación cubre M+H se precarga el desglose del pedido; no hay conversiones ni cambios al pedido. Se mantiene el rechazo de Cantidad positiva junto con M/H positivos (inconsistencia), unidad no acreditada, componentes sin informar y excesos. La prueba `f2WeighingFlow` cubre Cantidad, M/H con Cantidad 0 y M/H con Cantidad no informada: asignación, origen Bambúes, pesada simulada, guardado y recuperación.
- Límite acumulado: `lineLimits.ts` suma las asignaciones por pedido y línea contra Cantidad (JABAS) o M+H, y los componentes M y H por separado. Se aplica al crear, ajustar jabas, cambiar desglose y recuperar (la recuperación falla cerrada si excede). Solo se compara en JABAS.
- UND y JABAS no son equivalentes (INT03 y F2_LIVE_38: no se convierte UND a jabas sin correspondencia acreditada). Una línea M/H en UND se rechaza con ese motivo; las líneas M/H asignables exigen unidad JABAS.
- Criterio pendiente de confirmación funcional (Roberto): se acepta provisionalmente, solo para evaluación, Cantidad nula con M/H informados; un nulo no prueba campo vacío en origen.
- Corregido: en la app publicada las líneas de ruta nunca llegaban al editor de orígenes (solo las pruebas las inyectaban). Pesadas consulta ahora T1 y entrega las líneas al editor.

## Habilitación de Roberto y vigencia (autorizada 15/12; aplicada)

- Roberto (rol administrator sin cambios): 270 concesiones P07, 7 NET09 y alcance propio de evaluación del 01/12; no se copiaron evaluaciones de otros usuarios.
- Concesiones y alcances de Juan y Roberto vigentes hasta el 23/12/2026 23:59 Lima.
- Aplicados `20261215230000` (NET09 para administrator con concesión vigente) y `20261215231000` (compras consolidadas limitadas a las concesiones individuales, sin identidad, fecha ni vencimiento fijos). Prueba `tests/f56a1/net09_access.sql` en PG17. Una sola transacción; membresías restituidas; 99 migraciones sin cambios. Vuelta atrás documentada en `AVELIZA_PRIVATE`.
- Verificado por consulta: conteos, propietario y permisos de función, y datos visibles (7 rutas, 5 de destino Bambúes, 8 líneas de compra). No verificado: sesión web real de Roberto; su QA funcional es esa comprobación.

## Pendientes de cierre

- Criterio funcional (Roberto): aceptación provisional de Cantidad nula con M/H informados.
- Aplicado `20261215240000` (Bambúes, rutas canceladas y versión validadas en servidor; `hardware_scope` vacío; reversión `...rollback.sql`).
- Balanzas físicas: panel preparado y desactivado; ver `docs/F2_BALANZA_FISICA_PRUEBA.md`.

## Contraste con las cuatro vistas (15/12)

Cubierto en evaluación: compras y rutas con ajuste de carga frente a guía y tipo de jaba; grilla de demanda con distribución y pendiente en jabas; asignación por pedido y parcial, orden de salida de camiones y de atención; pesadas con origen, simulación, tickets y guardado.

Añadido con respaldo documental: zonas de entrega (`f2-delivery-zones-read`, solo lectura; TBM_CLIENTE autorizada el 15/12), tara precargada por tipo de jaba, listas por cliente (RF-24; sin máximo de siete), capacidad en jabas con aviso no bloqueante (B5) y enlace de pesada sustituta (RF-28).

Habilitado el 15/12 para evaluación: anulación de pesadas (`20261216100000` aplicado). Una pesada en lista cerrada no se anula (RF-30: requiere Supervisor Logístico, rol que la app no tiene).

### Recepción, stock, cierre y devoluciones (16/12)

Implementado como registro de evaluación según la guía de Almacenes y Despacho T2 del 27/10: recepción por pesada contra la línea de ruta (cross-docking sin doble pesada), mortandad, merma de traslado T1 contra kilos de guía ingresados, stock como suma de registros con conteo y merma de almacén, cierre de carga con hoja provisional y devoluciones con pesada propia. La validación en servidor (`20261216150000`) está preparada y probada en CI, **sin aplicar**. No incluye salidas desde almacén, existencias anteriores ni confirmación de carga.

### Persistencia operacional: qué se reutiliza (revisión 16/12)

| Componente existente | Estado | Uso previsto |
| --- | --- | --- |
| `t2.operational_duties`, `action_grants`, auditoría (P06) | Tablas y comandos privados; solo funciones `AUXILIAR` y `CHOFER` | Base de funciones y permisos definitivos; requiere añadir Pesador y Supervisor Logístico. |
| `t2.inventory_*` (P07) | Tablas vacías sin funciones de escritura sobre ellas | Saldos, recepciones, reservas y devoluciones compartidas. Cada saldo admite una sola unidad; la guía exige kg, aves y jabas juntos, por lo que hay que ampliarlo antes de usarlo. |
| Revisiones, recibos idempotentes e historial de `f2_eval_private` | En uso | Mismo patrón para guardar sin duplicados. |
| Sesión por usuario y jornada | Límite actual | No sirve como operación compartida: un Supervisor no puede corregir la sesión de otro usuario. |

`20261216200000` (sin aplicar) instala el permiso de Supervisor Logístico sin asignarlo, controles contra duplicados y `f2_eval_days()` para elegir jornada entre las ya autorizadas. La aplicación todavía usa la jornada fija 01/12.

### Consultas para Roberto
1. Recepción: la guía del 27/10 la define como la pesada al descargar y el Supervisor cierra el viaje; el contexto del 04/12 la da por pendiente. ¿Se confirma?
2. Stock: ¿con qué existencia inicial se arranca y en qué momento de corte?
3. Salida de camión: ¿quién es Supervisor Logístico y Nivel superior (confirmar carga, anular tras el cierre, cerrar el día)?
4. Tara: la guía del 27/10 (P18) dice que el pesador no la edita; la corrección FIX03 del HMI admite editarla con **Editar**. ¿Cuál rige? Se mantiene el comportamiento actual.
5. Sustituciones entre productos o sexos: ¿se permiten y quién autoriza?
6. Devoluciones: efecto sobre el pedido comercial y recolocación a otro cliente.
7. Tickets: campos obligatorios, numeración (TKT-fecha-correlativo es provisional) e impresión.
8. Pesaje: redondeo, tolerancia sobre pedido y criterio de lectura estable.
9. Cantidad vacía con M/H informados: confirmar la aceptación provisional.

### Para la operación definitiva (requiere autorización productiva)
1. Quitar la jornada fija 01/12 y la ventana de lectura 01/11–07/12 de las funciones de lectura.
2. Definir roles Pesador, Supervisor Logístico y Nivel superior; hoy `profiles` no los distingue.
3. Sustituir las concesiones que vencen el 23/12 por una asignación por rol con revocación.
4. Persistencia propia de pesadas, movimientos y cierres; la actual guarda una sesión de evaluación por usuario y jornada, no compartida.
5. Incorporar al historial de migraciones los cambios aplicados como candidatos.
6. Balanza: registrar el alcance de hardware y repetir la prueba física antes de activarla.

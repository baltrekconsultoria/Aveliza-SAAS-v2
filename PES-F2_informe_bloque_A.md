# PES-F2 · Informe de cierre del Bloque A (Pesadas T2)

Fecha: 28/12/2026 · Rama: `feature/avz-pes-f2` (desde `56ece87`) · En commits locales, sin push, sin publicación ni escrituras remotas.

## 1. Estado

| Punto | Resultado | Evidencia |
|---|---|---|
| A1 · Prueba de densidades que no terminaba | Corregida | `f2PurchaseDensities.qa.mjs` |
| A2 · Captura única en el tablero | Hecha | `SalesWorkspace.tsx` sin la pantalla HMI anterior |
| A2 · Kg físicos, simulados y mixtos | Hecha | Marca `F`/`S` por pesada y rótulo por lista y por registro grabado |
| A3 · Conservar selección entre pesadas | Comprobada | `avzPesF2Retention.qa.mjs` |
| A4 · Neto validado en servidor | Probada en local; **no aplicada en remoto** | Sección 2 |
| A5 · Aviso «descargue la balanza» tras recargar | Corregida | `f2PhysicalCrate.qa.mjs`, `f2WeighingFlow.qa.mjs` y revisión en Edge |

## 2. A4 · Validación SQL

Entorno: imagen oficial `postgres:17` (PostgreSQL 17.12, `sha256:00bac32e99d4…`) en un contenedor sin red ni puertos. Ninguna conexión a Supabase.

Ejecutado `tests/f56a1/evaluation_order_limits.sql` como lo hace CI (`ON_ERROR_STOP`): salida 0.

- Aceptados: pesada válida, ruido de coma flotante, envase sin tara, diferencia de ±0.01 kg.
- Rechazados (`EVAL_NET`): diferencia de ±0.0101 kg, neto cero o negativo, tara negativa, nulos o ausentes, texto, jabas cero, negativas o fraccionarias, elementos que no son objeto, lista de pesadas nula.
- Las pesadas ya guardadas que no cuadran se conservan; modificarlas sí se rechaza.
- Alta de jornada nueva: se comprueban todas sus pesadas.
- Reversa: elimina disparador y función, conserva la regla de taras, permite reinstalar y puede ejecutarse dos veces.
- Junto con la regla de taras: cada una rechaza su caso.

Las pruebas encontraron un hueco (una tara negativa con la cuenta cuadrada se aceptaba) y la regla se corrigió.

**Para aplicar en remoto** (requiere autorización): `supabase/candidates/20261228100000_f2_evaluation_capture_net.sql`; reversa en el `.rollback.sql`.

## 3. A5 · Alcance del bloqueo de descarga

El bloqueo se guarda en el navegador, por balanza, y se libera tras tres lecturas en cero observadas. Si no se puede escribir, la pesada no se registra. Comprobado al cambiar de vista, lista, asignación y pestaña, y al recargar.

Límites:

- No cubre otro navegador, perfil o equipo, ni datos del navegador borrados: el servidor no sabe si la balanza se descargó.
- Una pesada no guardada que se pierde al recargar sigue exigiendo descargar antes de volver a pesar.
- Probado con un conector simulado, no con balanzas reales.

## 4. `f2LiveFocus` sobre el tablero actual

Pasa en Edge (Windows) a 1366×768 y 1920×1080, con datos sintéticos y sin salida a internet. No se ha ejecutado en Linux con Chrome, que es como la corre CI. El workflow solo la dispara en `integration/f2-net09-persist07-candidate-20261130`.

| Antes comprobaba | Ahora comprueba |
|---|---|
| Aviso de recepción no acreditada en Compras | Aviso de herramienta de rutas fuera de alcance |
| Dos tráileres, cantidades parciales, traslado entre ellos | Igual; el traslado es arrastrando la entrega |
| M/H, contraste y reorden en la hoja | Sin cambios |
| Cuatro carriles con desplazamiento propio | Seis tarjetas de camión visibles y sin desplazamiento horizontal (los carriles ya no existen) |
| Límite de jabas de la asignación | El exceso no se registra sin fuente acreditada |
| Neto exacto en la HMI | Neto = bruto − tara de 2 jabas, rotulado como simulado |
| Tickets seleccionables | Listas seleccionables |
| Modo Pesaje sin menú ni desplazamiento | Modo trabajo tapa el menú y la página no se desplaza |
| Revisión de avance por pedido | Sin cambios |

No tiene equivalente en el tablero:

- Editar la tara a mano (ahora sale del catálogo de envases).
- El desglose M/H en la pantalla de pesaje.
- «Todo cabe sin desplazamiento» a 1366×768: los controles de captura caben, pero el pie de las listas requiere desplazarse dentro del modo trabajo.

## 5. Observación de la revisión visual

El panel de balanza física está dentro de «Orígenes, historial, cierre de carga y detalle», plegado y bajo el tablero. El operador debe abrirlo para registrar un peso físico. No se cambió en este bloque.

## 6. Regresiones

Suite completa tras el último cambio: **158 pruebas, 149 pasan, 9 fallan** con un script que las lanza todas con `tsx`. Antes del Bloque A: 157, 146 y 11. Las 9 ya fallaban entonces, con el mismo mensaje. Además: `tsc --noEmit`, `npm run build` y `npm run build:f2-live` correctos.

De esas 9, **3 fallaban por cómo se lanzaban**: pasan con el comando que usa CI (`node --import tsx --import ./scripts/qa/standalone-virtual-loader.mjs`).

- `WarehouseT2NavigationReleaseMounted`
- `WarehouseT2PurchasesReleaseMounted`
- `WarehouseT2StandaloneMounted`

Después se revisaron cuatro pruebas más que ya fallaban. Estaban desactualizadas, no había defecto en la aplicación, y ahora pasan:

| Prueba (`src/features/warehouseT2/`) | Qué había cambiado | Qué comprueba ahora |
|---|---|---|
| `WarehouseT2QaPage.qa.ts` | La HMI pasó a tema claro | Las mismas garantías (selección semántica, contraste, deshabilitado, estado en texto) sobre los botones de jaba actuales |
| `warehouseT2Fb04NoCrate.qa.ts` | El 16/12 se sumaron `C` y `JS`, y `SL` quedó histórico | La tara exacta de cada código y que `SL` sea el único histórico |
| `WarehouseT2BalanceMounted.qa.mjs` | El registro multijaba pasó a ser por viaje (26/11) | Editar el multijaba no altera el balance |
| `WarehouseT2R3MulticrateMounted.qa.mjs` | Lo mismo | Los seis casos R3-JABA, más el total definitivo pendiente y completo |

Resultado lanzando cada prueba como corresponde: **156 pasan y 2 quedan sin ejecutar** (`f2EvalDayContinuity` y `f2T1SiteDayReads`, que necesitan `psql.exe` local). No se repitió la suite entera: desde la última corrida solo cambiaron esos cuatro archivos de prueba.

`f2LiveFocus.browser.mjs` no entra en ese recuento; se ejecuta aparte (sección 4).

## 7. Decisiones para iniciar el Bloque B

| | Pregunta | Propuesta | Desbloquea |
|---|---|---|---|
| D1 | ¿«Captura manual» es digitar el peso o disparar la captura de la balanza? | Si es digitar: origen `manual`, con motivo y visible en consulta | B2 (requiere SQL) |
| D2 | ¿Qué es una torre y qué se registra de ella? | Número opcional por pesada, sin entidad nueva | B4 |
| D3 | ¿Cambiar la densidad sugerida exige motivo? ¿Quién puede? | Guardar valor sugerido, usado y motivo | B3 |
| D4 | Taras de `JR` y `CI`; ¿`SL` equivale a `JS`? ¿Quién mantiene el catálogo? | Solo administrador; desactivar en lugar de borrar | B5 (requiere SQL) |
| D5 | ¿«Grabar registro» agrupa por cliente o por cliente y camión? | Cliente y camión | B1 |
| D6 | ¿Quién anula pesadas de listas cerradas? | Supervisor, con motivo | B6 |
| D7 | ¿Se sigue en evaluación o se abre el registro operativo real? | Seguir en evaluación | Alcance |

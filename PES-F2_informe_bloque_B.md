# PES-F2 · Bloque B — Operatividad, catálogos y flujo de pesaje

Fecha: 29/12/2026 · Rama `feature/avz-pes-f2-bloque-b` desde `claude/avz-integrado-20261223` (`cd41e99`, PR #58).

Nada se ha desplegado, no se ha escrito en Supabase remoto y no se han modificado datos reales. El SQL es **candidato**.

## 1. Resumen funcional

| Ítem | Qué hace ahora |
|---|---|
| B1 Agrupación | Un registro (ticket) es de un solo pedido, línea, cliente, camión, origen y jornada. Dos camiones del mismo cliente ya no se mezclan. Los registros anteriores se siguen leyendo. |
| B2 Captura manual | Botón «Peso manual (evaluación)»: bruto y motivo obligatorio, tope 500 kg, neto positivo. Se distingue en todo momento: **M** ámbar (manual), **S** (simulado), **F** (físico). Guarda autor y motivo. |
| B3 Densidades | El origen precarga la densidad. Cambiarla exige motivo y conserva la sugerida y la usada, sin tocar el pedido. «Opciones del día» habilita o deshabilita jabas y variantes y agrega nuevas (p. ej. H7, PV2) sin duplicados. |
| B4 Torres y cantidades | Cantidad libre por pesada, número de torre opcional y pesada «Sin jaba · por unidades» (0 jabas, tara 0, unidades obligatorias). Caso 17 = 5 + 5 + 5 + 2 verificado. |
| B5 Maestro de jabas | En «Maestros T2» (administrador): alta, edición y activar/desactivar. Código único e inmutable, tara 0–50 kg con 3 decimales, identificador y auditoría. No se elimina. JR y CI quedan pendientes, sin tara; SL no se equipara a JS. |
| B6 Anulación supervisada | Quien tiene supervisión vigente anula una pesada ya grabada, con motivo. La original se conserva y los acumulados se recalculan. No se crean roles ni permisos. |

### Banderas

| Bandera | Activa | Requiere SQL |
|---|---|---|
| `VITE_F2_MANUAL_CAPTURE=1` | Captura manual | `20261229100000` |
| `VITE_F2_LOOSE_CAPTURE=1` | Pesada sin jaba (requiere además la anterior). Apagado: bloquea ticket y salida del camión | Corrección del despacho, pendiente |
| `VITE_F2_CRATE_MASTER=1` | Maestro de jabas y catálogo del servidor | `20261229110000` |
| `VITE_F2_CAPTURE_ANNULMENT=1` (ya existía) | Anulación; el botón de supervisor además consulta el permiso | `20261229120000` |

Sin las banderas, agrupación, torre, motivo de densidad y opciones del día funcionan con el servidor actual: solo agregan campos que el guardado ya admite.

## 2. Implementado, probado y pendiente

| Ítem | Implementado | Probado | Pendiente |
|---|---|---|---|
| B1 | Sí | Componentes, navegador, SQL | — |
| B2 | Sí | Componentes, navegador, SQL | Aplicar SQL; decidir si requiere habilitación individual |
| B3 | Sí | Componentes, navegador | Las opciones del día son de la sesión de cada usuario, no compartidas, y el servidor no las exige |
| B4 | Sí | Componentes, navegador, SQL | El cierre de despacho (DES) no admite pesadas sin jaba |
| B5 | Sí | Componentes, navegador, SQL | Aplicar SQL; taras de JR y CI |
| B6 | Sí | Componentes, navegador, SQL | Aplicar SQL; designar supervisores |

**Sobre «calcular el neto en el servidor»:** el servidor recalcula bruto − jabas × tara y **rechaza** la pesada si no coincide. No sobrescribe el valor enviado, porque las pesadas guardadas son inmutables y modificarlas rompería el guardado siguiente.

## 3. Archivos modificados

- Nuevos: `src/f2Live/listGrouping.ts`, `crateCatalog.ts`, `crateCatalogServer.ts`, `CrateMaster.tsx`, `dayConfig.ts`, `DayConfigPanel.tsx`.
- Modificados en `src/f2Live/`: `WeighingBoard`, `SalesWorkspace`, `DispatchLists`, `CaptureAnnulments`, `LiveApp`, `PhysicalScalePanel`, `captureSource`, `loadReconciliation`.
- Modificados en `src/features/warehouseT2/`: `WarehouseT2ConnectedSimulation`, `evaluationWeighingProgress`, `warehouseT2QaCrateTypes`.
- Pruebas: `scripts/qa/avzPesF2BlockB.qa.mjs`, `avzPesF2BlockB.browser.mjs`, `tests/f56a1/evaluation_pes_block_b.sql`, ajuste de `f2DispatchDocs.qa.mjs`, paso nuevo en `.github/workflows/f56a1-planning-pg17.yml`.

`f2DispatchDocs` usaba tres asignaciones distintas como si fueran una sola lista; ahora usa la misma asignación. Las comprobaciones no cambiaron.

## 4. SQL candidato y reversa (`supabase/candidates/`)

Orden de instalación, después de `20261228100000` (Bloque A):

| Candidato | Contenido | La reversa se niega si |
|---|---|---|
| `20261229100000_f2_eval_manual_capture_and_grouping` | Origen manual, pesada sin jaba, autor verificado, registro homogéneo | hay pesadas manuales o sin jaba |
| `20261229110000_f2_eval_crate_master` | Maestro de jabas, historial, RPC de lectura y edición | el maestro tuvo altas o cambios |
| `20261229120000_f2_eval_supervision_read` | Consulta de permiso de supervisión (solo lectura) | — |

Cada uno tiene su `.rollback.sql`. El candidato de maestro concede `execute` sobre `public.is_admin()` a `f2_eval_executor`.

## 5. Pruebas

| Prueba | Resultado |
|---|---|
| TypeScript (`tsc --noEmit`) | Correcto |
| `npm run build` | Correcto |
| `npm run build:f2-live` | Correcto |
| Suites QA | 157 de 159 correctas, cada una con su comando (las tres `*Mounted` usan el cargador virtual); 2 no ejecutadas |
| SQL en `postgres:17` local, sin red | 34 casos, bloqueo de reversas y reversa completa: correcto. Los dos trabajos SQL de `f56a1-planning-pg17` también pasan en local |
| Navegador Bloque B (Edge, datos sintéticos) | Correcto a 1366×768 y 1920×1080 |
| Navegador Bloque A (`f2LiveFocus`) | Correcto en ambas resoluciones, con y sin las banderas nuevas |
| CI (29/12) | F56A.1 completo, sus cuatro trabajos: correcto sobre `4639b7e` (run 52587504577). Hostinger release ZIP: correcto sobre `1064e27`; después solo cambiaron documentos y una prueba |

No ejecutado: balanza física, Supabase real, pantallas móviles, `f2EvalDayContinuity` y `f2T1SiteDayReads` (requieren `psql` local). El SQL se probó sobre la cadena mínima de evaluación, **no** sobre la cadena completa con los candidatos DES. `f2SelectiveOrderTransport` fallaba también en la rama base: simulaba respuestas de 3 ms y en Linux el lote terminaba antes de que volvieran los trabajadores retenidos (pausa de 250 ms). Ahora usa un reloj virtual; las aserciones se mantienen y la de recuperación es más estricta (tope 8 en vez de 10, para detectar una recuperación de golpe). Comprobado rompiendo el transporte de cuatro formas. No cambió el código del producto.

## 6. Evidencia visual

En `docs/evidence/pes-f2-bloque-b/` (datos sintéticos): maestro de jabas, origen precargado, error de validación, peso manual pendiente, 17 jabas en cuatro torres, motivo de densidad, pesos simulados y manuales, opciones del día, anulación supervisada y registros por camión.

## 7. Defectos corregidos

1. «Grabar registro» juntaba pesadas de dos camiones del mismo cliente.
2. A 1366×768, «Agregar a lista» quedaba fuera de pantalla tras sumar los controles nuevos.
3. A 1920×1080, los totales de la lista y «Cerrar» quedaban cortados.
4. El botón «Rangos kg/ave» medía 36 px de alto.
5. El maestro de jabas quedaba inaccesible si el maestro T2 estaba apagado.
6. Se pedía motivo de densidad al pesar sin jaba, y había que repetirlo en cada pesada.
7. Tras pesar sin jaba se perdía la jaba elegida.

Los puntos 2 a 7 aparecieron durante el desarrollo de este bloque.

## 8. Riesgos y decisiones pendientes

| # | Decisión | Mientras tanto |
|---|---|---|
| 1 | Tara de JR y CI | Inactivas, no se pueden usar |
| 2 | ¿SL equivale a JS? | No se asume |
| 3 | ¿La captura manual requiere habilitación individual, como la balanza física? | Bandera y alcance de evaluación |
| 4 | ¿Las opciones del día deben ser comunes a la sede? | Por usuario y jornada |
| 5 | ¿Las pesadas sin jaba deben entrar al cierre de despacho? | No entran |
| 6 | Nombres y significado de cada código de jaba y de PV2 | Sin nombre |
| 7 | Quiénes son supervisores logísticos | Nadie por defecto |

Riesgos: activar una bandera sin su SQL hace que el guardado rechace la captura manual o que el maestro no cargue; las sesiones de evaluación siguen siendo por usuario y jornada.

## 9. Rama, SHA y PR

- Rama: `feature/avz-pes-f2-bloque-b`.
- Código: `ee34320` (pantalla y pruebas) y `3377dd2` (SQL candidato).
- Prueba de transporte corregida: `4639b7e`.
- PR: https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/60, fusionado en `claude/avz-integrado-20261223` con autorización del usuario. Sin publicar.

## 10. Guion de validación con Roberto

Requiere un entorno de evaluación con el SQL aplicado y las tres banderas (necesita autorización aparte).

1. Maestros T2: revisar las taras, dar de alta una jaba de prueba y desactivarla. Confirmar JR y CI.
2. Asignar 17 jabas del mismo cliente a dos camiones y confirmarlos.
3. Pesadas: tocar la línea de origen y comprobar la densidad precargada.
4. Pesar 5, 5, 5 y 2 con torre; comprobar 17 / 17 y el neto de cada una.
5. En el segundo camión, cambiar la densidad y leer el motivo exigido; pesar unas aves sin jaba.
6. Grabar ambos registros y comprobar que salen separados por camión.
7. Sin permiso de supervisión, intentar anular una pesada grabada; repetir con supervisor.
8. Preguntar: ¿se lee bien el origen del peso? ¿Los botones están donde los espera el operador? Decisiones 1 a 7.

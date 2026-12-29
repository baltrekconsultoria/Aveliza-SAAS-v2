# PES-F1: informe de brechas, Pesadas T2

Fecha: 28/12/2026. Alcance: auditoría de solo lectura. No se modificó código, no se consultó ni escribió la base de datos y no se desplegó nada.

## 1. Resumen

1. **El módulo no está en `development`.** Pesadas T2 (`src/f2Live/`, `src/features/warehouseT2/`) existe en `claude/avz-integrado-20261223`, 972 commits por delante. La primera decisión es sobre qué base se trabaja.
2. **Todo lo que funciona es evaluación.** Las pesadas se guardan como documento JSON en `f2_eval_private`, con balanza simulada. No hay registro operativo de pesadas ni movimiento de inventario.
3. **Falta definir dos requisitos antes de construirlos:** "captura manual de peso bruto" y "jabas por torre". El concepto de torre no aparece en `src/` ni en `docs/`.
4. **No conviene fusionar las ramas de densidades ni de recuperación:** su comportamiento ya está en la rama integrada.
5. **No encontré un acta de la validación del 28/12** en las referencias consultadas (los documentos llegan al 24/12). El contraste usa los requisitos del encargo.

## 2. Referencias consultadas

| Rama | SHA | Relación con la integrada |
| --- | --- | --- |
| `development` | `986e9ea267ffe21b66ee3d36c96abf67db747c7d` | Tiene 4 commits documentales que la integrada no tiene |
| `claude/avz-integrado-20261223` | `56ece87bbdaae48609dd19c9a752847c39dc8515` | Base de esta auditoría |
| `claude/avz-fun-06a-20261223` | `5e59ef08940fde9562a6817c7d4e72301957b105` | Contenida |
| `claude/avz-pes-05-recovery` | `eee19c1209792cb1f1d0101e934ad6f49981d5b9` | No contenida; equivalente presente vía `bea0cf5` |
| `claude/avz-t2-12-densities-20261221` | `7ca17b6634a44e780e10100b727f244c0b08dfe7` | No contenida; cargador, hook y sus pruebas son idénticos en la integrada |

Diferencia menor en PES-05: la rama de recuperación ofrece motivo de ajuste en todas las líneas; la integrada solo en las que difieren.

Un merge simulado de la integrada sobre `development` produce 3 conflictos, todos documentales: `docs/GOV_RESTRICTIONS_REVIEW_20261207.md`, `docs/PROJECT_STATUS.md`, `docs/ROADMAP.md`. Esto no prueba compatibilidad funcional.

El checkout local está en `feat/f2-t2-persistence-foundation-20261125` (`2fa984e`, 25/11). No debe usarse como base de PES-F2.

Versión publicada según documentación (no verificada en Vercel): https://avelizafase2.vercel.app. El historial registra AVZ-PES-19 (`f97a817`) como publicado; `docs/ESTADO_20261224.md` todavía indica `f3cdef6`.

## 3. Verificación ejecutada

Sobre una copia aislada de `56ece87`:

- `tsc --noEmit`: sin errores.
- 39 suites de Pesadas (`scripts/qa/avz*`, `scripts/qa/f2*`, `src/f2Live/*.qa.ts`, `src/features/warehouseT2/*`): aserciones aprobadas.
- `f2PurchaseDensities.qa.mjs` imprime `PASS` pero el proceso no termina (queda un recurso abierto). Se debe corregir antes de usarlo en CI.
- Dependencias tomadas de otra copia local, con `vite` 6.4.3 (lock 6.4.6) y `react-router-dom` 7.18.1 (lock 7.18.6).
- **No ejecutado:** pruebas SQL de `tests/f56a1/` (requieren PostgreSQL), pruebas con navegador real, balanzas físicas y comprobación contra la base.
- Según la revisión de dos workflows, la CI no se activa sola en la rama integrada.

## 4. Requisitos

"No integrado" significa: existe en `56ece87`, no en `development`. "Probado" significa probado en local con datos sintéticos, no aprobado funcionalmente.

| # | Requisito | Clasificación | Qué falta |
| --- | --- | --- | --- |
| R1a | Preselección de densidades | Implementado y probado, no integrado | Comprobación visual de la precarga con densidad real |
| R1b | Corrección controlada | Parcial · requiere decisión | Se puede liberar con "Selección libre", pero no queda motivo ni rastro del cambio |
| R2a | Selección de código de jaba | Implementado y probado, no integrado | Botones `JR` y `CI` deshabilitados: no tienen tara |
| R2b | Mantenimiento del catálogo | Pendiente · requiere decisión | Catálogo fijo en TypeScript y duplicado en SQL; sin interfaz ni RPC |
| R3 | Jabas variables por torre | Parcial · requiere decisión | La cantidad por pesada es libre; no existe la entidad "torre" |
| R4 | Captura manual de peso bruto | Requiere decisión | No hay campo para digitar el peso |
| R5 | Tara y neto | Implementado y probado, no integrado | El servidor valida la tara, pero no recalcula el neto de las capturas |
| R6 | Guardado en su lista | Parcial | Ver 4.1 |
| R7 | Capturas consecutivas | Implementado, no integrado | No hallé una aserción específica de que se conserven las selecciones |
| R8 | Duplicados e historial | Parcial | Ver 4.2 |
| O1 | Selección de pedidos y orígenes | Implementado y probado, no integrado | Pesar exige camión confirmado |
| O2 | Consulta y reversión | Parcial | La anulación exige motivo y conserva historial; no alcanza a pesadas ya grabadas en un registro |
| O3 | Acumulados por pedido y lista | Implementado, no integrado | Se calculan desde el documento de evaluación |
| O4 | Separación evaluación / real | Implementado | No existe todavía el flujo operativo real |

### Evidencia (`56ece87`)

- **R1:** `src/f2Live/WeighingBoard.tsx:51-56` (preselección), `:95-108` y `:246-250` (bloqueo por origen); `originPrefill.ts`, `purchaseDensityLoader.ts`; RPC `f2_eval_line_densities`. Pruebas: `f2PurchaseDensities`, `avzPes15`.
- **R2:** `src/features/warehouseT2/warehouseT2QaCrateTypes.ts:17-25`; `WeighingBoard.tsx:47-48` y `:248` (7 botones y "Más tipos"); tabla `f2_eval_private.crate_tares` en `supabase/candidates/20261216240000_f2_evaluation_crate_tares.sql:8-12`. Catálogo pendiente en `docs/FUNCTIONAL_DECISIONS.md`.
- **R3:** `WeighingBoard.tsx:45-46` y `:235`; validación en `SalesWorkspace.tsx:197-198`.
- **R4:** `SalesWorkspace.tsx:176-188`. La estación usa balanza simulada. La física existe (`PhysicalScalePanel.tsx`), está desactivada (`VITE_F2_PHYSICAL_SCALE`) y no se probó con hardware (`docs/BALANZAS_TRASPASO_20261224.md`). El servidor solo acepta origen `simulator` o `hardware` (`20261214210028_...sql:135`, `20261215240000_...sql:24-25`).
- **R5:** `SalesWorkspace.tsx:193-202`; disparador de tara en `20261216240000_...sql:14-32`. El recálculo de neto que vi en `20261216200000_f2_evaluation_supervisor_scope.sql:55-131` cubre recepciones y devoluciones, no capturas.
- **R7:** `WeighingBoard.tsx:218`.
- **R8 y O2:** RPC `f2_eval_session_save` e historial en `20261214210028_...sql`; `20261216100000_f2_evaluation_capture_annulment.sql`; `WeighingBoard.tsx:275-276`; `CaptureAnnulments.tsx`.

Verifiqué directamente el código que sustenta las brechas de R2, R4 y R5, la agrupación de 4.1 y los dos riesgos de 4.2; el resto de las citas proviene del mapeo de código de solo lectura.

### 4.1 Brechas de guardado (R6)

- **"Grabar registro" agrupa por nombre de cliente**, no por lista ni camión (`WeighingBoard.tsx:220-226`). Puede cerrar juntas pesadas de camiones distintos del mismo cliente. Requiere confirmación.
- Una pesada no se guarda sola: queda en memoria y en un borrador de la pestaña hasta "Guardar evaluación" u otro guardado.
- La posición de las listas vive solo en el navegador (`listSlots.ts`).

### 4.2 Riesgos de duplicado (R8)

El servidor ya tiene identificador de solicitud idempotente, control de revisión, identificadores únicos de captura e historial inmutable. Quedan:

- **Segunda interfaz de captura** montada en la misma pantalla (`WarehouseT2WeighingHmi`, `SalesWorkspace.tsx:416`), que registra sin ave ni unidades.
- **Panel físico:** se vuelve a montar al cambiar de asignación y pierde el estado que exige descargar la balanza (`SalesWorkspace.tsx:416`, `PhysicalScalePanel.tsx`). Deducido de la lectura del código, no reproducido. Bloquea la activación de balanzas físicas.

## 5. Decisiones funcionales

| ID | Pregunta | Propuesta | Bloquea |
| --- | --- | --- | --- |
| D1 | ¿"Captura manual" es digitar el peso o que el operador dispare la captura de la balanza? | Si es digitar: origen `manual`, con motivo y visible en consulta | R4 |
| D2 | ¿Qué es una torre y qué se debe registrar de ella? | Número de torre opcional por pesada, sin entidad nueva | R3 |
| D3 | ¿Cambiar la densidad preseleccionada exige motivo? ¿Quién puede? | Guardar valor sugerido, valor usado y motivo | R1b |
| D4 | Taras de `JR` y `CI`; ¿`SL` equivale a `JS`? ¿Quién mantiene el catálogo? | Solo administrador; desactivar en lugar de borrar | R2 |
| D5 | ¿"Grabar registro" agrupa por cliente o por cliente y camión? | Cliente y camión | R6 |
| D6 | ¿Quién anula pesadas de listas cerradas? (ya pendiente en `ESTADO_20261224.md`) | Supervisor, con motivo | O2 |
| D7 | ¿PES-F2 sigue en evaluación o abre el registro operativo real? | Seguir en evaluación | Alcance |

## 6. Propuesta de PES-F2 (sin iniciar)

**Base (confirmada por el usuario el 28/12/2026):** rama nueva desde `claude/avz-integrado-20261223` (`56ece87`), por ejemplo `feature/avz-pes-f2`. `DEVELOPMENT_RULES.md` pide partir de `development`, pero ahí no está el módulo. La regla permite continuar un candidato desde una base acordada; llevar la integrada a `development` debe ser un paso aparte, con su propia revisión.

### Bloque A: se puede implementar directamente

| Orden | Trabajo | Archivos | SQL | Pruebas |
| --- | --- | --- | --- | --- |
| A1 | Corregir el proceso que no termina en la prueba de densidades | `scripts/qa/f2PurchaseDensities.qa.mjs` | No | La propia suite |
| A2 | Quitar la segunda captura, conservando el resto de la sección | `SalesWorkspace.tsx` | No | Solo existe una vía de captura; `f2WeighingFlow`, `avzPes*` |
| A3 | Fijar con pruebas la conservación de selecciones (R7) | `scripts/qa/avzPes15.qa.mjs` o nueva | No | Dos capturas seguidas sin reseleccionar |
| A4 | Validar `net = gross - crates × tara` en servidor (R5) | Nuevo archivo en `supabase/candidates/` con su rollback | Sí | SQL local: caso válido, inválido e historial previo intacto |
| A5 | Conservar el estado de descarga de la balanza al cambiar de asignación | `SalesWorkspace.tsx`, `PhysicalScalePanel.tsx` | No | `f2PhysicalCrate`, caso de cambio de asignación |

A2 asume que ninguna función de la interfaz antigua se usa en operación; conviene confirmarlo al revisar el cambio.

### Bloque B: depende de decisiones

| Orden | Requisito | Archivos previsibles | SQL |
| --- | --- | --- | --- |
| B1 | D5: agrupación del registro | `WeighingBoard.tsx` | No previsto |
| B2 | D1: peso manual | `WeighingBoard.tsx`, `SalesWorkspace.tsx`, `captureSource.ts` | **Sí:** el servidor rechaza cualquier origen nuevo |
| B3 | D3: motivo de corrección | `WeighingBoard.tsx`, `SalesWorkspace.tsx` | Por confirmar |
| B4 | D2: torre | Los mismos | Por confirmar; no si es un campo opcional |
| B5 | D4: mantenimiento de catálogo | Catálogo TS, pantalla de maestros | **Sí:** ampliar `crate_tares` (vigencia) y añadir RPC de escritura |
| B6 | D6: anulación en listas cerradas | `CaptureAnnulments.tsx` | Por confirmar |

No se necesita ninguna migración para empezar. Las que aparezcan deben extender el modelo existente. En este módulo el SQL vive en `supabase/candidates/` y se aplica a mano, no en `supabase/migrations/`. Instalarlo en el proyecto Supabase o publicar la web requiere autorización expresa (`AGENTS.md`, niveles 2 y 3).

**Criterio de cierre:** typecheck y build correctos, suites de Pesadas en verde, pruebas SQL locales para cada cambio de servidor, recorrido visual en el puesto y validación funcional registrada por escrito. Entrega en bloques revisables, uno por requisito.

## 7. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Partir de una base equivocada y perder trabajo | Fijar `56ece87` como base y verificar el SHA al iniciar |
| Los disparadores validan el documento completo: un cambio puede impedir guardar jornadas existentes | Validar solo registros nuevos y probar con historial previo |
| Catálogo de taras divergente entre cliente y servidor | Una sola fuente al implementar B5; mientras tanto, mantener la prueba de equivalencia |
| Se toma la evaluación como operación real | Mantener los rótulos y decidir D7 explícitamente |
| `SalesWorkspace.tsx` concentra mucha lógica en líneas muy largas: conflictos y revisión difícil | Un solo responsable del archivo por bloque |
| Autorizaciones de evaluación con vencimiento y personal de vacaciones hasta el 03/01 | Revisar `docs/PERMISOS_VIGENCIAS_20261224.md` antes de planificar pruebas en línea |

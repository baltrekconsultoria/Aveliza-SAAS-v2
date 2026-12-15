# F56B — Solicitud de intervención agrupada (15/12/2026)

Estado: **pendiente de autorización**. No ejecutada. Sin IDs ni datos comerciales; los artefactos con identificadores están en `AVELIZA_PRIVATE`.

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

## Límites

Persistencia solo de evaluación; revocación según snapshot de sentencia (una operación en curso puede concluir). No certifica operación productiva, pesadas físicas ni vínculo comercial por línea.

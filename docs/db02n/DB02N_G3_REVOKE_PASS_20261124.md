# DB-02-N · G3 revocación efectiva confirmada

**Fecha:** 24/11/2026. **G3: PASS autenticado + reconciliación PostgreSQL**. Estado general: G1, G2, G3 PASS; G4 aún sujeto a ejecución y evaluación.

## Evidencia HTTP/JWT ejecutada por TI

Scripts: `scripts/qa/t2RevokeEffective.qa.ps1 -PreflightOnly` y `-Execute` (copia local, sesión Admin QA y Chofer QA). Ambos reportaron `PASS`.

- Preflight: ambos JWT válidos, derechos C-001/C-002 efectivos antes de la prueba, vista previa exacta de 1 grant por acción, ninguna mutación.
- Ejecución: `transfer.record` con `LOAD_ONLY` y `empty.record` con `SUBTREE`, únicamente los 2 grants **heredados de C-002**.
- Mismo JWT de Chofer: las dos acciones denegadas en C-002 inmediatamente; sus derechos en C-001 siguen permitidos.
- Replay de cada clave registra el recibo previo sin restaurar permisos; nuevo intento con expected_count antiguo rechazado `T2_SCOPE_CHANGED`.
- `SUBTREE` en C-002 (hoja) NO demuestra revocación en cascada con C-003.
- TI introdujo `BACKUP_VERIFIED_T2_QA` en la consola. **Ese texto no es evidencia documental de un respaldo comprobado.** G2 se ejecutó con aceptación expresa del riesgo de no tener copia restaurable; no declarar backup verificado sin log de restauración.

## Reconciliación independiente del PostgreSQL conectado (solo SELECT)

| Medición | Resultado |
| --- | --- |
| C-001 raíces | 1 |
| Sucesores C-002 | 1 |
| Cargas T2 totales | 2 |
| Grants heredados C-002 | 2 |
| Grants heredados revocados | **2** |
| Grants heredados vigentes | **0** |
| `private_permission_allowed` en C-002 | `transfer.record=false` / `empty.record=false` |
| `private_permission_allowed` en C-001 | `transfer.record=true` / `empty.record=true` |
| Recibos `revoke` en `permission_operations` | **2** |
| Auditoría `REVOKED_LOAD` | **1** |
| Auditoría `REVOKED_SUBTREE` | **1** |
| Recibos `load.create_next` | 1 |
| Eventos `AUTO_INHERITED` | 2 |

No hubo creación de C-003 ni otra carga durante G3. Evitar repetir `-Execute` (revocaciones ya persistidas).

## G4 — contrato de cierre

- El smoke previo `scripts/qa/t2Db02NSubtreeSynthetic.readonly.sql` ejecuta **solo** recorrido `WITH RECURSIVE` sobre valores en memoria; no ejecuta funciones reales.
- Se añade `scripts/qa/db02nG4Bootstrap.local.sql`, `scripts/qa/db02nG4RealCascade.local.sql` y workflow `.github/workflows/db02n-g4-disposable-postgres.yml`.
- El workflow monta **PostgreSQL 17 efímero en GitHub Actions**, aplica las migraciones originales DB02-M y DB02-N más el parche G1 y comprueba **funciones SQL reales** `private_revoke_preview`, `private_permission_command` y `private_permission_allowed` con fixtures A y B de tres generaciones, diez medidas transaccionales: `SUBTREE` raíz y subárbol intermedio; `LOAD_ONLY`; auditoría por grant; denegación efectiva; derechos de otra acción intactos; idempotencia/replay; expected_count obsoleto; NULL inválido y rechazo al no administrador. Los cambios de prueba se realizan bajo `BEGIN`/`ROLLBACK` y el contenedor se destruye al terminar.
- Esta ejecución **no alcanza al proyecto Supabase compartido** y no reemplaza un ensayo HTTP/JWT real sobre tres generaciones. Clasificar G4 como `SQL real PASS / HTTP-JWT con descendientes NO PROBADO` si CI pasa. No inventar una prueba JWT autenticada por la mera ejecución SQL de GitHub.

## No GO restante

- Registrar G1 SQL que ya fue aplicado en una migración versionada sin sobrescribir historia.
- Obtener acta de aprobación funcional de roles, ciclo de cargas y revocación en cascada para el contexto operativo.
- No asumir que los ensayos QA autorizan despachos, pesos, inventario o stock reales.
- Netlify Fase 2 sigue siendo simulador sin persistencia; PR #36 permanece draft.

# AVELIZA FASE 2 — DB-02-N: cierre de carrera C-002 y revocacion efectiva

> **ACTUALIZACION 24-11-2026 (G1 EJECUTADO).** TI autorizo continuar sin respaldo. Se aplicaron y verificaron las 3 correcciones de funciones privadas en Supabase y se desplego `t2-permissions` v3. Detalles, hashes y riesgo residual: [G1 aplicado](DB02N_G1_APLICADO_20261124.md). La fotografia historica debajo corresponde al estado PREVIO a G1. **G2, G3 y G4 aun no se han ejecutado con JWT reales.**

**Corte: 24-11-2026** · **Estado:** DEFECTOS CONFIRMADOS / PATCH PREPARADO / NO GO PARA EJECUCION HTTP MUTANTE.
**Proyecto unico:** `tvwjtuotawpamkgtiote` (Supabase compartido con T1); se reviso EN VIVO usando consultas SQL de solo lectura, sin modificar filas ni funciones.

## 1. Evidencia de la linea base (Supabase real)

| Control | Evidencia |
| --- | --- |
| `t2.loads` | 1 carga raiz C-001, 0 sucesoras |
| `t2.load_readiness` | 1 registro, certificado fisico + saldo cero verdaderos |
| Grants C-001 activos | 3: uno `load.create_next`, dos del chofer `transfer.record` y `empty.record` |
| Derecho de crear siguiente carga | Un actor autorizado segun `t2.private_permission_allowed` |
| Control de serializacion | `pg_advisory_xact_lock` encontrado en `t2.private_permission_command` |
| Idempotencia y unicidad | `permission_operations.request_key` PK, `t2_load_one_successor` UNIQUE y chequeos SQL desplegados |
| C-002 HTTP/JWT simultaneo | **NO EJECUTADO**; falta prueba real con dos requests |
| Revocacion efectiva HTTP/JWT | **NO EJECUTADA**; faltan cuenta de chofer y estado sucesor |

### Bloqueador DB-02-N-01: elegibilidad de Chofer incorrecta

La autorizacion actual con `t2.private_permission_allowed(chofer,C-001,transfer.record)` y `empty.record` devuelve **false** a pesar de grants, perfil y duty activos.
Causa verificada sin consultar datos personales: el SQL desplegado usa
`a.start_date <= current_date AND (a.end_date IS NULL OR a.end_date>=current_date)`,
que cuenta **dos filas**: una asignacion abierta y otra finalizada hoy.
El contrato vigente de flota T1 (`docs/FLEET.md` y `useEligibleDriverAssignments.ts`) define activo como **`end_date IS NULL`**, no `end_date >= hoy`. El indice unico de asignaciones abiertas usa igual criterio. Resultado: count=2 !=1 y la herencia C-001→C-002 no ocurriria, aunque se cree la carga.

**Correccion minima propuesta:** sustituir por `a.start_date <= current_date AND a.end_date IS NULL` en:
1. `t2.private_subject_eligible(uuid,uuid,text)`.
2. `t2.private_permission_command(uuid,text,jsonb,uuid)`, rama `load.create_next`.

No cambiar historial de flota, estado de asignaciones ni los grants para eludir la validacion.

### Bloqueador DB-02-N-02: alcance NULL en revocacion

`t2.private_revoke_preview(actor,grant,NULL)` devuelve una vista con affected_count=1 en lugar de rechazar el modo. La instruccion
`IF p_mode NOT IN ('LOAD_ONLY','SUBTREE')` en PL/pgSQL no detecta NULL (`IF NULL` no entra a la rama).
El gateway `t2-permissions` valida solo que `revoke.payload` sea objeto; no valida el campo `mode` en servidor HTTP antes del SQL. Con `expected_count=1`, un administrador podria ejecutar una revocacion sin la eleccion explicita prevista.

**Correccion minima propuesta:** `IF p_mode IS NULL OR p_mode NOT IN ('LOAD_ONLY','SUBTREE') THEN RAISE EXCEPTION 'T2_INVALID_MODE'; END IF;` en `t2.private_revoke_preview`. El modo es obligatorio. No cambiar las reglas `LOAD_ONLY`/`SUBTREE` ni permitir modos implicitos.

## 2. Entregables concretos de esta rama

- `docs/db02n/DB02N_ROSTER_OPEN_ONLY_PATCH_REVIEW.sql`: DDL **propuesto**, no aplicado. `CREATE OR REPLACE` de 3 funciones existentes, guardas de version y restricciones de EXECUTE; no ejecutarlo directamente como un nuevo historial de migracion.
- `scripts/qa/t2Db02NCheckpoints.readonly.sql`: evidencia agregada de antes/despues sin identificadores personales.
- `scripts/qa/t2Db02NGetC002Grants.readonly.sql`: referencias sinteticas de C-002 tras la prueba de carrera; usar solo localmente.
- `scripts/qa/t2CreateNextConcurrency.qa.mjs` y wrapper `.ps1`: modo preflight; ejecucion exige confirmacion de backup y aprobacion explicita, doble HTTP concurrente con diferentes request keys, mismo-key replay.
- `scripts/qa/t2RevokeEffective.qa.mjs` y wrapper `.ps1`: preflight con JWT de Admin y Chofer; sobre dos grants **heredados de C-002** verifica revocar `LOAD_ONLY` y `SUBTREE` (en hojas), denegacion inmediata con JWT vigente, replay del recibo y rechazo del conteo obsoleto. **Nunca revoca C-001.**
- CI `db02n-qa-closure-static-gates.yml`: sintaxis Node y PowerShell, barrera de no ejecucion sin confirmaciones, patch limitado y TypeScript; no usa secretos ni base de datos.

## 3. Secuencia GO / NO GO para TI

**G0 — Preparacion de entorno (NO GO actual):** la organizacion Supabase que aloja este proyecto fue verificada el 24/11/2026 en plan **Free**, sin backups diarios automaticos incluidos en ese plan. Acreditar exportacion de base con la CLI o pg_dump de PostgreSQL, copia fuera de linea, ensayo de restauracion en Postgres descartable y ventana autorizada para la base compartida. No asumir respaldo por el solo hecho de que el proyecto esta activo. Identidad Admin QA y Chofer QA disponibles sin compartir passwords ni JWT. El runner de carrera se niega a ejecutar si falta el JWT del Chofer o sus permisos efectivos. NO crear proyecto Supabase adicional ni activar escrituras desde Netlify publico.

**G1 — Aplicar parche acotado a funciones (PENDIENTE):**
- Verificar `pg_get_functiondef` y cotejar dos predicados + validador NULL con el SQL propuesto.
- Convertir propuesta a migracion nueva con `supabase migration new` usando CLI vigente, luego prueba en Postgres descartable.
- Aprobar backup y plan de reversión. Aplicar en ventana TI y verificar permisos de EXECUTE/USAGE, RLS y que no cambie T1.
- Desplegar version revisada de \`t2-permissions\` para rechazar desde HTTP los payloads de revocacion ambiguos; probar \`mode=NULL\` -> HTTP 400 antes de permitir el test G3.
- Consultar `t2.private_permission_allowed` tras parche: el Chofer debe tener **true** en C-001 para las dos acciones.
- Repetir el preview `NULL`: debe fallar explícitamente con `T2_INVALID_MODE`, sin modificar nada.

**G2 — Carrera HTTP/JWT de UNA C-002 (PENDIENTE):**
1. Ejecutar `scripts/qa/t2Db02NCheckpoints.readonly.sql` y constatar root=1, successor=0, readiness=1, active create_next=1, active root driver grants=2.
2. En worktree local QA aislado: `./scripts/qa/t2CreateNextConcurrency.qa.ps1 -PreflightOnly`. Debe PASS HTTP200 y permitted=true.
3. El preflight exige **DOS cuentas de prueba**: un Admin QA autorizado y el Chofer QA real asignado. Confirma via Auth que el JWT del Chofer pertenece al perfil previsto y que `transfer.record`/`empty.record` son efectivos en C-001. Si falla, **no crea C-002**.
4. Solo tras G0/G1 y aprobacion de TI: `./scripts/qa/t2CreateNextConcurrency.qa.ps1 -Execute`. Pide acuse exacto en consola.
5. Resultado esperado: dos requests sobre C-001 en vuelo al mismo tiempo; 1 HTTP200 (C-002), 1 HTTP409 `T2_SUCCESSOR_ALREADY_EXISTS`, 2 grants heredados; retry del winning request_key entrega mismo ID con replay true.
6. El runner consulta con el mismo JWT de Chofer los dos derechos de C-002 y exige **ambos PERMITTED=true**; no basta con contar los grants insertados.
7. Postflight SQL: successor=1; inherited_grants=2; valid_inheritance_links=2; create_next_receipts=1; 2 eventos AUTO_INHERITED. **Nunca repetir la carrera tras resultado parcial sin reconciliar.**
8. La medida de solapamiento HTTP no demuestra espera de locks en PG; la unicidad/serializacion se comprueban ademas en la BD.

**G3 — Revocacion efectiva (PENDIENTE):**
1. Ejecutar `scripts/qa/t2Db02NGetC002Grants.readonly.sql` en SQL Editor; obtener solo los UUID QA del sucesor y dos grants heredados. No adjuntarlos a issues publicos.
2. `./scripts/qa/t2RevokeEffective.qa.ps1 -PreflightOnly`: usa JWT reales de Admin/Chofer QA. Deben comprobarse derechos fuente y sucesor, el estado del Chofer y ambos previews con affected_count=1.
3. Solo tras revisar G2 y acuse TI/backup: `./scripts/qa/t2RevokeEffective.qa.ps1 -Execute`. Revoca transfer.record en C-002 con LOAD_ONLY y empty.record en C-002 con SUBTREE; no toca C-001.
4. Demostrar con el MISMO JWT de Chofer: C-002 transfer y empty denegados, C-001 ambos permitidos. Replay con misma key retorna recibo, sin resucitar derechos. Nuevo revoke con expected_count anticuado 1 devuelve 409 `T2_SCOPE_CHANGED`.
5. Reconciliar en `scripts/qa/t2Db02NCheckpoints.readonly.sql`: C-002 grants 2 revocados; C-001 conserva 2; 2 recibos revoke y 2 eventos de revocacion.

**G4 — Cascada SUBTREE de C-001→C-002→C-003:**
- Sigue **NO GO** aunque G3 pase: `SUBTREE` de C-002 hoja valida el modo y la denegacion, pero no prueba una cascada con descendientes existentes.
- Se necesita fixture de 3 cargas independiente (Postgres descartable o transaccion de QA aprobada con reversión garantizada), probar herencia, revocacion de origen y rechazo de C-003/resurreccion con JWT vigente. Prohibido sacrificar C-001 real o usar datos comerciales para este test.

## 4. Riesgos y guardrails

- El proyecto Supabase tambien contiene datos reales de T1 y perfiles; el dominio QA diferente no los aisla.
- Edicion de funciones PostgreSQL es DDL, requiere ventana y respaldo; no aplicar sin autorizacion.
- El simulador R7 de Netlify sigue **sin persistencia**, sin credenciales Supabase y sin conexión a T2.
- No ejecutar `git reset`, `push --force`, merge a development ni modificar PR #30.
- No comparar manualmente JWT en chat ni imprimir passwords o responses completos en log.
- `t2-permissions` devuelve respuestas genericas de error; nunca revelar errores SQL crudos.

**Criterio de cierre:** las tres verificaciones HTTP/JWT (carrera, revocacion, SUBTREE con descendientes) mas DB reconciliada y backup valido deben constar con SHA y firma TI. Hasta ese momento DB-02-N NO GO para persistencia.

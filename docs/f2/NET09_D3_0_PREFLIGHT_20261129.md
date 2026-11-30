# NET-09 D3.0 — preflight documental e integración

**Fecha:** 29/11/2026. Solo inspección Git; no se creó candidato ni se realizó fusión, cambio funcional, despliegue o intervención de base de datos. La respuesta aparentemente favorable del responsable funcional es **conformidad preliminar comunicada**, alcance por precisar; no equivale a aceptación funcional integral F6. Aceptación técnica de seguridad Data/TI pendiente. D3 bloqueado. [Matriz F6](NET09_F6_MATRIZ_Y_F7_20261129.md) y [entrega F7](NET09_F7_ENTREGA_INTEGRACION_20261129.md) mantienen resultados y límites.

## Referencias revalidadas al inicio

```text
development                                   c1076d0c375d8109170eaacef6d9cd8adbce23f0
review/net09-ro-f3b-pg17                      912a1a33f3093d9519d8604487a06fc5cb768fff
ops/net09-identity-preflight-20261129          6769d602ae73d5b2ac4fbe7698279265f7881855
qa/f2-r7-netlify-standalone-20261124          bd68c50546b239f8acc8f5950177b058b156296a
review/net09-persist07-integrated-20261128    55aea0dcd5d8784455a7cafaf1237f998b8be01e
docs/f2-net09-persist07-coordination-20261128 2795addb7b49efcc9be1c57412352ba6aeb8af07
```

La referencia de coordinación es el HEAD observado **antes** de publicar estos documentos y avanza por esta documentación. Se consultó `git ls-remote --heads` y se descargaron objetos por SHA con `git fetch --no-tags origin <sha...>`, sin checkout ni cambio del worktree. Worktree activo `audit/net09-f3d-20261128`, HEAD 912a1a3, con modificaciones y archivos no rastreados preexistentes que se conservaron. Los heads deben revalidarse antes de cualquier decisión.

## Inventario y divergencias

[Inventario completo clasificado](NET09_D3_0_INVENTARIO_20261129.md): `git diff --name-status --no-renames` directo, sin límite API, más log Data/NET-09. La clasificación es heurística y exclusiva por ruta; no demuestra pertenencia funcional definitiva ni cierra dependencias.

| Árbol base → destino | Rutas | Interpretación |
| --- | ---: | --- |
| development → NET-09 | 669 | `development` es ancestro; diferencia acumulada de 471 commits, **no** lista mínima NET-09. |
| publicadora → NET-09 | 475 | Diferencia directa, incluye cambios de otros frentes; no usar como plan automático de publicación. |
| Data → NET-09 | 106 | Diferencia entre árboles; no confundir con los 76 cambios de NET-09 desde el ancestro común. |
| NET-09 → operativa | 19 | Documentos, herramientas de operación y QA; no incluye cambios de frontend ni migraciones en este corte. |

Tres vías por ancestro común, con `git merge-base` y diffs por lado, sin ensayo de merge:

- Publicadora/NET-09: ancestro `52a1c8e105a303e7cdb6ae455265ad29e239d457`; 18 rutas cambiadas en publicadora y 461 en NET-09. Cuatro fueron modificadas por ambos y sus contenidos finales difieren: `netlify.toml`, `src/features/driverRepartoT2/DriverRepartoT2Page.tsx`, `src/features/warehouseT2/WarehouseT2StandalonePreview.tsx` y `src/features/warehouseT2/WarehouseT2WeighingHmi.tsx`. Son riesgos de integración, **no conflictos textuales demostrados**. En `netlify.toml` publicadora añade CSP de standalone `connect-src 'none'`; NET-09 añade `ignore = "exit 0"` en otra sección. Una resolución textual no prueba seguridad ni convivencia.
- Data/NET-09: ancestro `98c4401030b91ae088392c14408ecb81c48cfed0`; 34/76 rutas por lado. Dos rutas tocadas por ambos son las migraciones P07 `20261128181532` y `20261128190329`; sus blobs son respectivamente `bfbd2e9c74a90d271bf871be1144c847bf4fc06c` y `ae65c1016af944aa27e76f2a561afe877bb6bf6b` en ambos HEAD. No hay archivos comunes con contenido final distinto en este par según el inventario; no se ha ensayado merge ni se excluyen conflictos semánticos.
- Coordinación/operativa: mismo ancestro `98c440...`; seis rutas tocadas por ambos, tres con contenido final distinto: `docs/HANDOFF.md`, `docs/PROJECT_STATUS.md`, `docs/ROADMAP.md`. Reconciliar decisiones semánticamente sin reemplazar ni duplicar el planning Data.

La migración formal NET-09 `20261128194132_net09_ro_f3d_candidate.sql`, blob `10298f4b0f81c6936dc1cae17468f4962b9f423d`, está en NET-09 y no en el corte Data examinado; ya fue instalada según F5B. Las candidatas bajo `docs/` no son migraciones adicionales. No reaplicar, renumerar ni usar repair para aparentar historia. Revalidar catálogo alojado por canal autorizado en una ventana posterior, sin asumir que este cotejo Git sea su estado actual.

## Dependencias mínimas identificadas — límites

No es un parche cerrado ni autoriza cherry-pick. Los imports y contratos muestran al menos:

1. Entrada `t1-read-local.html`, `src/t1ReadLocal/{main,panel,Net09ReadCandidate,style}` y `vite.t1-local.config.ts`; esta configuración fuerza sesión efímera y sustituye el adaptador mock en el build aislado.
2. `src/lib/supabase.ts`, `AuthProvider`, `SupabaseAuthAdapter`, `readSupabaseProfile`, tipos/contexto/errores y `LoginPage`; preservar el Auth y comportamiento de otros módulos. El corte NET-09 modifica el cliente Supabase y el adaptador respecto a development, por lo que no basta copiar la entrada.
3. `P07T1ReadPanel`, `intF037MinimalRoute`, `intF037MinimalRpcTransport`, `IntF035PurchasesTable`, `IntF035HmiContextQa`, `intF035PurchaseTypes`, `WarehouseT2R7Presentation` y sus imports transitivos. El nombre P07 del panel no activa el worker P07.
4. Dependencias y lockfile compatibles: React, React DOM, router, Supabase, Vite, plugin React, Tailwind y tipos/herramientas; `package.json` y lockfile difieren. No sustituirlos íntegramente sin reconciliar los usos existentes.
5. Contrato SQL instalado de dos RPC de lectura, rol y controles RLS/ACL de la candidata exacta; sus precondiciones, pruebas y operación no son equivalentes a volver a aplicar su migración.
6. Tests focalizados, paquete operativo y documentación de restricciones/recuperación. Ver inventario para el resto de archivos; grafo transitivo y compatibilidad completa quedan por confirmar en candidato aislado.

## Alternativas razonadas

- **Integración deliberada sobre development:** revisar y portar el cierre transitivo y pruebas de NET-09, reconciliar Auth/lockfile y cambios Data. Menor alcance potencial, pero seleccionar commits sin analizar dependencias puede omitir fixes y cambios ya instalados.
- **Candidato desde corte integrado Data/NET-09:** preservar blobs y ambos historiales, resolver semántica y probar diferenciales; reduce divergencia conceptual pero puede arrastrar numerosos cambios no aprobados. Data conserva su secuencia propia.
- **Promover directamente la rama publicadora o el draft:** NO-GO en este corte. La publicadora es un standalone y puede publicar automáticamente; el draft sirve solo NET-09. Ninguno acredita convivencia, y sus configuraciones/redirecciones y artefactos difieren. No se elige ni ejecuta alternativa antes de las decisiones y ensayo.

## Convivencia NET-08 / NET-09 para diseño y prueba

- Definir explícitamente rutas y propiedad de `/`, entrypoints y archivos; NET-08 tiene redirect `/* → /index.html` y NET-09 draft `/ → /t1-read-local.html`. Las reglas pueden capturarse mutuamente según orden y condiciones. Preservar el acceso aprobado a NET-08.
- Aislar los assets y el `base` de Vite; dos builds pueden competir por `/assets`, index, hashes y rutas. Una ruta prefijada para NET-09 es una opción a estudiar, no un diseño ya aprobado. Cualquier cambio de base o empaquetado genera otro artefacto y exige recertificarlo.
- El standalone NET-08 tiene CSP `connect-src 'none'`; NET-09 requiere `connect-src 'self'` y origen Supabase aprobado. Definir cabeceras por ruta efectivas sin debilitar el resto ni añadir `unsafe-inline` a scripts. Verificar no-store, noindex, nosniff, DENY, no-referrer y CSP reales.
- Acordar Auth y privacidad por ruta, redirección/recarga y logout, sin exponer el draft privado por accidente; el standalone QA no acredita convivencia con Auth real. No copiar variables secretas al frontend.
- Inventariar Functions y Edge por deploy y configuración efectiva, rutas/rescrituras y código no relacionado. Los directorios vacíos del draft F5C son evidencia solo de ese deploy. No activar o desactivar configuraciones globales por inferencia.
- Reconciliar `package.json`, lockfile, `vite.qa.config.ts`, Vite aislado, PWA/service worker, entrada normal y build. Evitar que PWA, caché o fallback de una aplicación sirva la otra. Mantener P06 OFF, P07 cerrado y SEC-01 independiente.

## Futuro ensayo aislado — comandos y gates, no ejecutados aquí

Solo cuando se acuerde el método, partir de un checkout o copia aislada que no toque el worktree existente y no conecte el entorno a Supabase/Netlify productivos. Antes de decidir cualquier integración, sobre SHAs fijados y con objetos presentes:

```powershell
git status --short --branch
git merge-base <SHA_A> <SHA_B>
git log --left-right --cherry-pick --oneline <SHA_A>...<SHA_B>
git diff --name-status --no-renames <SHA_A> <SHA_B>
git diff --check <SHA_BASE> <SHA_CANDIDATO>
```

En candidato aislado revisado, con datos sintéticos y dependencias del lockfile: `npm ci --no-audit --no-fund`, `npm run lint`, `npm run build:qa-standalone`, `node scripts/qa/net09F5aBrowser.qa.mjs`, `node scripts/qa/net09F5aBundleCheck.mjs`, `node --import tsx src/features/warehouseT2/intF037MinimalRpcTransport.qa.ts`, y las suites de despacho NET-08 del workflow `.github/workflows/f2-r7-standalone-qa-checks.yml`. Inspeccionar ese workflow antes de ejecutarlo: incluye empaquetado/subida de artefacto CI; no equivale a deploy. Cotejar endpoints y middleware con fixtures, una RPC por acción, aislamiento, expiración/revocación, logout y retrasos. Registrar cualquier resultado no observado; no reutilizar la prueba sintética como evidencia alojada.

El workflow histórico `.github/workflows/net09-f3d-pg17.yml` exige exactamente 89 migraciones y prepara 89→90. El árbol actual ya incorpora la formal 90; **no ejecutarlo sin adaptar y revisar sus precondiciones al corte real**, en stack desechable, sin modificar historia ni apuntar al alojamiento. No repetir F5B ni instalar por inferencia. El lint global tuvo un error Deno P06 previo: reevaluar sobre el candidato sin atribuirlo a NET-09 ni cambiar P06 automáticamente.

**GO de ensayo:** responsables, inputs, referencia recuperable, catálogo y límites claros; ninguna alteración en worktrees protegidos; fixtures/red aislados y CI requerido. **NO-GO:** deriva de SHA/catálogo, ACL/funciones no acreditadas, migración duplicada, conflicto sin resolución revisada, pérdida NET-08, rutas/CSP/Functions ambiguas, identidad no individual, escritura no autorizada, recuperación no practicable o aceptación ausente.

## Secuencia propuesta D3.0–D3.5

- **D3.0 — documental:** inventarios y riesgos de este corte; sin candidato. Conforme para su alcance de análisis según el usuario; siguiente gate D3.1. No autoriza D3.2 ni posteriores.
- **D3.1 — decisiones:** precisar conformidad funcional preliminar; recibir aceptación técnica/seguridad y funcional por separado, decidir equivalencias y responsables.
- **D3.2 — diseño y candidato aislado:** acordar alternativa, rutas y grafo; reconciliar fuentes/migraciones en copia sin tocar ramas activas; revisión y ensayos sintéticos/CI.
- **D3.3 — integración gobernada:** revisión de cambios y reconciliación con Data y development; cualquier integración o escritura remota requiere el alcance y autorización aplicables. Ninguna activación P07 implícita.
- **D3.4 — certificación del artefacto de convivencia:** build identificado, privacidad y smoke autorizados, NET-08 y NET-09, CSP/redirects/Functions/Auth, evidencia y recuperación practicable; cambios frente al draft se recertifican.
- **D3.5 — decisión y ejecución de release:** aprobación explícita D3, ventana, responsable y plan de recuperación; publicación solo si se autoriza, verificar después y registrar componente/versión. No equivale al GO general T2.

F7 es una entrega preparada con estas barreras, no una publicación. La identidad viewer sigue activa sin concesión según último control comunicado; desactivación auditada preparada, no ejecutada. P07 cerrado, P06 OFF, SEC-01 independiente. Data mantiene su planificación y certificaciones propias.

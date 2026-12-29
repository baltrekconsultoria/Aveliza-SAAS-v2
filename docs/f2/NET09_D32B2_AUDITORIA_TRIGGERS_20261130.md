# D3.2B.2 — auditoría de triggers y propuesta D3.3A

**Corte:** 30/11/2026; inspección estática del árbol candidato, sin ejecución remota. Destino GitHub verificado por lectura: `baltrekconsultoria/Aveliza-SAAS-v2`, rama predeterminada `development`. La lectura exacta del ref de la rama candidata devolvió 404 y la búsqueda no devolvió coincidencias; repetir inmediatamente antes de un eventual push. `origin` apunta a un repositorio local protegido y nunca es destino de push.

La clasificación de PR supone destino `development` y los archivos del candidato; cambiar base o rutas cambia los resultados. La inspección de triggers y referencias a scripts es estática: scripts dinámicos, políticas externas, cambios posteriores o integraciones instaladas requieren revisión adicional. La configuración y los webhooks de Netlify alojados no se consultaron; no hay garantía de que el push no cause un deploy externo. **Publicación bloqueada hasta que TI/Data confirme ese punto y autorice explícitamente push y CI.**

| Workflow o grupo | Push de rama candidata | PR posterior a development | Clasificación / advertencia |
| --- | --- | --- | --- |
| `f2-integrated-candidate-ci.yml` | Sí, por rama exacta | No | Certificación sintética y PG17 desechable; no deploy ni escritura remota intencional; aún sin ejecución GitHub. El push y la ejecución del CI deben autorizarse juntos. |
| `hostinger-release.yml` | No | Sí, por rutas modificadas | Empaquetado conectado con variables públicas y subida de ZIP como artefacto CI; no es un deploy en el YAML revisado. `workflow_dispatch` también existe en `development`; no accionarlo sin alcance. |
| `f2-t2-a1-integration-schema-ci.yml` | No | No | Escritura remota posible a su rama fija mediante `git push`; no activar por otra base ni lanzar por inferencia. |
| `f2-t2-security-lock-refresh.yml` | No | No | Escritura remota posible a su rama fija; modifica lockfile y ejecuta `git push`. |
| `f2-t2-persist06-disposable.yml` | No | No | Incluye PG desechable y un job de negativos HTTP contra endpoint alojado; no es solo offline. No ejecutarlo por este gate. |
| `f2-t2-persistence-foundation.yml` | No | No | Contratos y empaquetado de artefacto QA; no despliegue en el paso examinado. |
| `f2-r7-standalone-qa-checks.yml` | No | No | Certificación y ZIP QA con subida de artefacto; filtros apuntan a ramas QA históricas. |
| `net09-persist07-integrated-offline.yml` | No | No | Certificación histórica; usa supuestos de 89 migraciones y candidatos anteriores. No ejecutarla ciegamente. |
| `db02n-g4-disposable-postgres.yml`, `f2-t2-a2-rbac-disposable.yml`, `f2-t2-controlled-activation-gates.yml`, `f2-t2-int02-domain-contract.yml`, `f2-t2-int03-inventory-contract.yml`, `f2-t2-int04-disposable-postgres.yml`, `f2-t2-int04b-dependency-gates.yml`, `f2-t2-operational-foundation-readonly.yml`, `f2-t2-security-qa.yml` | No | No | No aplican a estos eventos; sus filtros y pasos deben revisarse si se escoge otra rama/base o se propone ejecución manual. |
| `hw01-hardware-qa.yml`, `net09-f3c-cadena-pg17.yml`, `net09-f3c2-supabase.yml`, `net09-f3d-pg17.yml`, `net09-f5a-frontend.yml`, `net09-ro-disposable-pg17.yml`, `persist07-sales-order-replica.yml`, `persist07-sharepoint-delta.yml` | No | No | No aplican a estos eventos; varios preparan fixtures o versiones históricas y requieren revisión previa si se usan. |

En el `development` observado, la colección `.github/workflows` contiene únicamente `hostinger-release.yml`. GitHub exige que un workflow exista en la rama predeterminada para `workflow_dispatch`; por eso el workflow nuevo usa **push limitado a la rama candidata**, no una supuesta ejecución manual que todavía no estaría disponible. [Regla oficial de GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch). Otros workflows declaran manual en el candidato, pero su presencia allí no basta para despacharlos.

En el workflow nuevo se revisaron los scripts llamados directamente: el navegador bloquea salidas externas y usa respuestas simuladas; las pruebas PG restringen host/puerto y comprueban identidad del contenedor; el empaquetador no invoca Netlify. La CI instala dependencias y descarga imágenes/herramientas públicas en runner desechable: `npm ci` ejecuta scripts de instalación, por lo que el lockfile y la cadena de suministro siguen siendo una dependencia de confianza. `contents: read`, checkout sin credenciales persistidas, sin `secrets.*`, sin paso de deploy o push y sin subida de artefactos. La sintaxis YAML/Bash y guardias se comprueban localmente; **no sustituye una ejecución real ni revisión independiente de todos los imports y acciones externas**.

## Construcción local reproducible del contexto

Sobre checkout limpio y dependencias fijadas, con nombres de salida nuevos para evitar sobrescritura, la siguiente secuencia prepara ambos perfiles **solo con valores sintéticos**. La aplicación conectada compilada con dominio `.invalid` queda deshabilitada por la guardia de origen existente; su resultado es una prueba de empaquetado, no un acceso real.

```powershell
$env:VITE_AUTH_MODE='supabase'
$env:VITE_QA_MODE='false'
$env:VITE_ENABLE_T1_PURCHASE_READ='true'
$env:VITE_ENABLE_NET09_MINIMAL_READ='true'
$env:VITE_ENABLE_T2_PRODUCTIVE_RPC='false'
$env:VITE_ENABLE_WAREHOUSE_T2_PREVIEW='false'
$env:VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_only'
npm run build:qa-standalone
$env:VITE_SUPABASE_URL='http://127.0.0.1:54321'
node node_modules/vite/bin/vite.js build --config scripts/qa/net09-d32b1-vite.config.ts
$env:D32B2_PROFILE='synthetic'
$env:D32B2_ARTIFACT_NAME='d32b2-synthetic-test'
node scripts/qa/d32b2PrepareArtifact.mjs
$env:VITE_SUPABASE_URL='https://synthetic.example.invalid'
$env:D32B2_APPROVED_ORIGIN='https://synthetic.example.invalid'
npm run build:net09-integrated
$env:D32B2_PROFILE='connected'
$env:D32B2_ARTIFACT_NAME='d32b2-connected-test'
node scripts/qa/d32b2PrepareArtifact.mjs
node scripts/qa/d32b2Artifact.qa.mjs
$env:D32B2_ARTIFACT_NAME='d32b2-synthetic-test'
node scripts/qa/d32b1Coexistence.browser.mjs
```

El empaquetador aborta si el destino ya contiene archivos; elegir otro sufijo permitido y adaptar el nombre esperado por la prueba, nunca limpiar un directorio ajeno. En una futura ventana explícitamente autorizada, el responsable aportará por el procedimiento privado aprobado la URL, la clave **publicable** y `D32B2_APPROVED_ORIGIN`; deben coincidir con el origen de la guardia existente. Reconstruir el perfil conectado y su contexto desde el SHA aprobado; no reutilizar el dry-run ni imprimir variables. El resultado `build-profile.json` marca los dos ensayos anteriores como `syntheticOnly`. Un contexto válido contiene `site/_headers`, `site/_redirects`, entradas y 404; `netlify.toml` y directorios Functions/Edge vacíos están en el directorio padre aislado. No ejecutar la CLI desde la raíz del repositorio: su `netlify.toml` global tiene otra CSP. Verificar la configuración final y el aislamiento efectivo del sitio antes de cualquier acción alojada.

## Comandos propuestos — NO EJECUTAR en D3.2B.2

Solo tras aprobar alcance, ausencia de auto-deploy y ejecución automática de CI, desde el candidato limpio. Si la rama ya existe, hay deriva, hay error de red o el estado es incierto, detener; no forzar. El SHA final del checkpoint lo aporta `git rev-parse HEAD` y debe cotejarse con el entregable antes de ejecutar.

```powershell
git status --short --branch
$candidateSha = (git rev-parse HEAD).Trim()
$remoteBranch = 'integration/f2-net09-persist07-candidate-20261130'
git remote -v
git remote add github-review https://github.com/baltrekconsultoria/Aveliza-SAAS-v2.git
git remote get-url github-review
git ls-remote --exit-code --heads github-review "refs/heads/$remoteBranch"
if ($LASTEXITCODE -ne 2) { throw 'STOP: existe el ref o la consulta no devolvió ausencia inequívoca' }
git push github-review "${candidateSha}:refs/heads/$remoteBranch"
```

`git ls-remote --exit-code` debe devolver 2 para ausencia; un error distinto o resultado existente detiene. Antes de añadir el remoto, comprobar que `github-review` no existe y que la URL es exacta; no incluir credenciales en URL o argumentos. Tras un push autorizado, cotejar ref remoto con `$candidateSha`, identificar el run disparado por ese push y verificar `head_sha` y jobs; no hacer segundo push o ejecutar manualmente ante incertidumbre. Un eventual PR requiere una autorización distinta, revisión de filtros y, para base `development`, consideración del empaquetado Hostinger. No fusionar.

El CI nuevo reconstruye 89 archivos temporales saneados, ejecuta la formal hacia 90 en stack propio PG17, Auth/PostgREST y barreras; comprueba NET-08/NET-09/P07, builds de ambos perfiles con datos sintéticos, CSP local y bundle. El job tiene filtros `push` de una única rama y no depende de `workflow_dispatch`; resultados, disponibilidad de imágenes, runner y política de red aún deben comprobarse en GitHub cuando se autorice. No activar el workflow histórico 89→90 sobre el árbol actual de 90.

Antes de un eventual draft Netlify, se requiere autorización separada, versión y origen aprobados, aislamiento de Functions/Edge, privacidad real probada sin sesión, rutas/cabeceras HTTP efectivas, estabilidad del sitio y recuperación. La CLI local consultada indica que `deploy` puede empaquetar Functions y Edge, por lo que el draft debe ejecutarse desde el contexto aislado generado y verificarse, no desde la raíz del repositorio. Ninguna de estas acciones está autorizada o ejecutada aquí.

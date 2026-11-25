# F2 R7 — Netlify QA aislado (24-11-2026)

## Source of truth
- Checkpoint recuperado desde ZIP: `bb097dfa842845604ee62786cfb3dc1cf90bae23`, branch inmutable `qa/f2-r7-recovered-20261124`.
- Esta rama `qa/f2-r7-netlify-standalone-20261124` agrega exclusivamente configuración de publicación y checks QA. No edita Supabase, Auth, SharePoint, RLS, Edge Functions, tablas, hardware ni reglas funcionales.
- Desplegar desde esta rama como entorno **de simulación F2 R7**, no la aplicación general. PR #30 permisos T2 y PR #32 checkpoint/ZIP permanecen separados.

## Configuración obligatoria de Netlify
- Team: Baltrek (validar en UI, no Alexis individual)
- Repositorio: `baltrekconsultoria/Aveliza-SAAS-v2`
- Nombre: `Avelizafase2` / `avelizafase2.netlify.app` si sigue disponible
- **Branch to deploy:** `qa/f2-r7-netlify-standalone-20261124` (NO `development`)
- Base directory: vacío
- Build command: `npm run build:qa-standalone` (debe coincidir con `netlify.toml`, que prevalece sobre UI)
- Publish directory: `dist-qa-standalone` (NO `dist`)
- Node: v22 (`netlify.toml`)
- QA_DISPATCH_EXPERIMENT: `0` (no habilitar experimentos no aprobados)
- No agregar variables `VITE_SUPABASE_*`, secretos de Auth, servicio, SharePoint, ni credenciales. El simulador no requiere backend.
- No conectar dominio productivo ni añadir roles reales de aplicación. El dominio Netlify es público por defecto si no se configura privacidad; revisar protección de acceso en el equipo.

## Aislamiento verificable
La configuración original `vite.qa.config.ts`:
1. Define `qa-demo.html` como entry y lo renombra a `index.html`.
2. Desactiva `publicDir` y carga la app autónoma `WarehouseT2StandaloneQaApp`.
3. Bloquea módulos de Supabase, SharePoint, Graph, AppRouter, AuthProvider, repositorios y analítica.
4. Bloquea APIs de red y persistencia que encuentre en los módulos `src` incluidos.
5. Produce `build-info.json` con SHA/fecha/buildId y bandera de source dirty.
6. Prohíbe experimentar con el módulo opcional B3B por defecto.

`netlify.toml` añade fallback SPA, `noindex,nofollow`, cabeceras básicas y no-cache para index. **No sustituye un control de acceso**: proteger el preview desde Netlify si se requiere privacidad.

## Gates antes del primer Deploy
1. Confirmar que `.github/workflows/f2-r7-standalone-qa-checks.yml` pasó (TypeScript, suites de despacho, bundle QA). No declarar PASS sin resultado real.
2. Verificar que en el deploy final aparecen `Aveliza · Fase 2 · R7 QA`, `DATOS SINTÉTICOS / QA`, el SHA nuevo y `RELEASE QA`; no carga formularios de login T1 ni llama endpoints.
3. Revisar manualmente navegaciones Tablero, Compras y Balance, Hoja de despacho, HMI y Mi reparto T2. **C/D/E no estaban cerrados al momento del QA anterior.**
4. Verificar los campos 0 y 85 frente a saldo 84, cancelación, sobrecarga, recarga sin persistencia, y casos QA-08 a QA-15 según evidencia.
5. No confundir esta entrega visual con QA integrado backend T2. DB-02-N, permisos, RLS, stock, trazabilidad y demás gates de operación siguen abiertos.

## Pruebas locales útiles
```powershell
npm ci
npm run lint
npm run qa:warehouse-t2-dispatch-board
npm run qa:warehouse-t2-dispatch-sequence
npm run qa:warehouse-t2-dispatch-sheet
npm run qa:warehouse-t2-dispatch-projection
npm run qa:warehouse-t2-dispatch-experiment
npm run build:qa-standalone
```
Confirmar `dist-qa-standalone/index.html` y `dist-qa-standalone/build-info.json`. No publicar `dist`, `.env.local`, `.env.production.local`, `.git` ni `node_modules`.

## Estado al preparar este documento
- Código QA recuperado remoto: VERIFICADO.
- Configuración Netlify aislada: COMMIT PREPARADO.
- Pruebas de CI remotas: PENDIENTE DE RESULTADO.
- `npm ci` en el contenedor local de inspección: no concluyó por fallo interno de npm, sin resultados válidos de build ni suites. No interpretarlo como defecto de la aplicación.
- Netlify del equipo Baltrek: AÚN NO CREADO/DESPLEGADO desde esta rama.
- Aprobación funcional completa/GO: PENDIENTE.

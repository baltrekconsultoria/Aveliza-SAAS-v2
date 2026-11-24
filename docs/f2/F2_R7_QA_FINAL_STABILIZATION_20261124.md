# Fase 2 R7 — estabilización QA y paquete Hostinger (24-11-2026)

**Estado: PREPARADO / NO APTO TODAVÍA PARA ZIP NI PUBLICACIÓN.**

## Identidad de la versión

- El navegador Hostinger probado por TI mostró **Fase 2 R7 QA**, prefijo de commit `e0701685c379`, compilación `2026-11-20T19:51:43.731Z`, build `bcea04bf-9f34-49ed-b2ce-91201ec28d22`.
- El commit `e0701685c379` **no se encontró** en el repositorio GitHub conectado. No inferir que la rama remota `feat/phase2-t2-dnd-qa` contiene exactamente el código de R7.
- Esta rama de estabilización se creó desde `feat/phase2-t2-dnd-qa` **solo para conservar preparación aislada**. No contiene nuevas correcciones funcionales ni acredita equivalencia con R7.
- Antes de modificar componentes o lanzar el ZIP, localizar/publicar desde la copia local de TI el commit R7 completo, revisar `git status` y establecer una referencia reproducible. Nunca sobrescribir trabajo local ni hacer `push --force`.

## Evidencia QA recibida (simulador con estado efímero)

| Caso | Evidencia reportada | Alcance |
| --- | --- | --- |
| QA-01 | Mercado Norte 96 aves, 12/20 jabas | captura PASS |
| QA-02 | Reducción a 80 aves, pendiente 16, 10/20 jabas | captura PASS |
| QA-03 | Aviso por sobrecarga 22/20 y aceptación explícita | captura de aviso y aceptación; bloqueo sin checkbox no comprobado |
| QA-03B | Cancelación del camión, recuperación de pendientes | captura PASS |
| QA-04 | Línea incompleta «falta aves/jaba», acción no confirmable | captura PASS para línea; encabezado completo no demostrado |
| QA-05 | Reordenar dentro de zona y restaurar orden | captura PASS |
| QA-06 | Filtro Zona Centro (2 pedidos) y Ver todos (5) | captura PASS |
| QA-07 | 40 aves asignadas, 56 pendientes; 5/20, disponible 15 | captura PASS |
| QA-08 | Mercado Norte 56 aves en T2-MOCK-02, 7/24 | captura compatible con PASS |
| QA-09 | Valores 0 y 85 frente a saldo 84 muestran errores | capturas, bloqueo efectivo tras clic aún no documentado |
| QA-10 a QA-15 | TI reportó pruebas satisfactorias; capturas parciales | verificar por caso antes de declararlos todos PASS |
| Bloque B | Editor de referencia a3 abierto; densidad QA 10 aves/jaba guardada; 18 programadas intactas | captura PASS del caso de corrección |
| Bloque C | Hoja de despacho | manual pendiente |
| Bloque D | Pesaje HMI | manual pendiente |
| Bloque E | Mi reparto T2 | manual pendiente |

**No hacer cambios funcionales sobre hipótesis.** Lo observado como PASS debe mantenerse. La aceptación de sobrecarga con checkbox es una regla a confirmar con negocio, no un fallo demostrado. La visualización de botón de confirmación activo para cantidades inválidas requiere intentar confirmación y observar si cambia estado; no declarar vulnerabilidad sin reproducción.

## Contrato de correcciones cuando se ubique R7

1. Partir del código exacto R7; comparar con fuente remota. Revisar escenarios QA y diferencias de montaje entre simulador efímero y QA autenticado.
2. Auditar y, si se reproducen fallos, corregir en alcance mínimo: validación serverless del simulador (sin backend), saldo de aves, equivalentes, idempotencia UI, reversión, permisos de botones, mensajes, doble scroll, navegación y foco.
3. Crear casos de regresión para cada defecto corregido. Ejecutar `npm ci`, `npm run lint`, `npm run build`, `qa:warehouse-t2-dispatch-board`, `qa:warehouse-t2-dispatch-sequence`, `qa:warehouse-t2-dispatch-sheet`, más suites relevantes presentes en package.json.
4. Completar manual C/D/E antes de declarar aprobación funcional integral.
5. Publicar una evidencia con commit exacto, resultados y restricciones de modo QA. Distinguir demo sintética de una QA conectada.
6. Solo tras aprobación de TI, generar ZIP `dist/*` en raíz, verificar `index.html`, assets, rutas SPA, PWA/Service Worker, encabezado QA, ausencia de secretos y dominio Hostinger **de pruebas**; no desplegar automáticamente.

## STOP GATES

- Prohibido tocar Supabase, SQL, RLS, Auth, Edge Functions, SharePoint, Graph, balanzas físicas, datos operativos o la rama de permisos PR #30.
- Prohibido fusionar a `development` o desplegar cambios al sitio Hostinger sin QA de artefacto y aceptación.
- La prueba DB-02-N de carrera HTTP/JWT, la herencia/revocación completa, P01/P02 stock-retornos y la integración frontend/back siguen independientes y pendientes: no aprobarlos por el simulador.
- El simulador R7 mostrado en navegador dice «Datos sintéticos / los cambios no se guardan». No habilitar persistencia por accidente.
- Un dominio diferente **no aísla** el Supabase compartido.

## Entrega posterior

- Rama/código fuente R7 identificado, auditado y versionado.
- Matriz de defectos comprobados y cambios mínimos.
- Log de regresión por commit y QA visual pendiente/cerrado.
- ZIP validado y descargable para carga manual a Hostinger o preview aislado en Netlify.


## Recuperación verificada desde ZIP recibido el 24-11-2026

**Se resolvió la ausencia del objeto Git local en la PC del operador.** El ZIP `Aveliza-SAAS-v2.zip` aportado por TI contiene el historial `.git/objects`; se reconstruyó un repositorio Git aislado sin copiar configuraciones ni hooks del ZIP. Hallazgos:

- Commit `e0701685c379743a58a4266b27f9ca572a257a31`: **EXISTE en el ZIP**, rama local `integration/phase2-r7-sharepoint-qa`; no existe aún en el GitHub remoto conectado.
- Checkpoint posterior `bb097dfa842845604ee62786cfb3dc1cf90bae23`: rama local `checkpoint/aveliza-f2-b3b-qa-20261120`, descendiente de e070. Contiene los controles manualmente observados «Asignar parte» y «Acepto la sobrecarga», ausentes de e070; es mejor **candidato** para la fuente del QA de las capturas. La identidad exacta del build Hostinger R7 debe confirmarse; el banner e070 puede estar desactualizado.
- HEAD del ZIP: `ee46ca50ca9e9644fe89e97a4ea9918e974da781`, rama `feat/phase2-t2-dnd-qa`, **anterior** al checkpoint.
- Un `git bundle` incremental de 45 commits con base requerida `ee46ca50ca9e9644fe89e97a4ea9918e974da781` fue verificado, para que TI importe la historia sin `.env.local` ni `node_modules`. Crear branch remoto QA aparte y validar SHA antes de fusionar PR #32.
- Se generó un ZIP limpio mediante `git archive` del checkpoint bb097, sin `.git`, `node_modules`, `.env.local`, `.env.production.local` ni fuentes tipográficas.
- `npm run lint` del checkout limpio bb097: PASS.
- `npm run build` y suites `tsx`: **NO VERIFICADOS**. El ZIP incluye dependencias opcionales nativas de Windows (`esbuild` y `rollup`) que no funcionan en Linux. La reinstalación desde npm no concluyó por conectividad; no atribuir a defecto funcional ni declarar PASS.

### Seguridad y siguientes pasos

El ZIP original **contiene archivos `.env.local` y `.env.production.local`**: PROHIBIDO subirlo a GitHub/Netlify, anexarlo al PR o compartirlo como paquete de publicación. No imprimir, reenviar ni copiar valores secretos. Nunca desplegar `dist` del ZIP antiguo como prueba del build R7.

Primero importar el bundle en una copia del repo cuyo historial contenga ee46; luego publicar exclusivamente `qa/f2-r7-recovered-20261124`, verificar el commit bb097 en GitHub y recién después comparar la fuente con el simulador. Retomar estabilización y configuración de Netlify sobre rama QA aprobada. Mantener PR #32 en draft.

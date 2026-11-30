# NET-09 / D3.2B — checkpoint local, 30/11/2026

**Dictamen: NO-GO para D3.3 y publicación.** Candidato parcial de revisión; compilaciones sintéticas PASS, certificación integral incompleta. Usuario autorizó alternativa B, construcción y ensayos locales; no publicación, intervención de plataformas ni operación productiva. Aceptación técnica Data y delegación al frente, pausa de Data solo 30/11 y conformidad funcional interpretada por operador están en [D3.1](NET09_D3_1_DECISIONES_20261130.md). Roberto debe evaluar el flujo integral; ninguna interpretación supone aceptación final.

## Identidad y trazabilidad

- Copia Git independiente `Aveliza-D3-2B-candidato-20261130`, rama `integration/f2-net09-persist07-candidate-20261130`, base Data `55aea0dcd5d8784455a7cafaf1237f998b8be01e`; los objetos se obtuvieron del repositorio local sin cambiar sus referencias. La documentación proviene de coordinación `afdb00b8e703ad831fdd67553131d37a9020ce56` y del diff D3.1 aislado.
- Commit local de código `6cd855e1d25308bd519de90bd8b2b0957bbc735d`; ajuste de tipos de fixture `99c21a10df00125362dd78a0532e032dae94888b`; el HEAD documental posterior se obtiene con `git rev-parse HEAD`. No hay push ni integración en ramas activas. La copia local deja `origin` apuntando al repositorio local protegido; **no hacer push a ese remoto**. Para revisión, identificar un destino y autorización separados.
- NET-09 `912a1a33`: configuración de build sin mock, migración formal, pruebas F5/F3D y referencias operativas. Operativa `6769d602`: scripts de perfil/denegación y sus pruebas offline, con espacios finales normalizados; no ejecutados conectados. Publicadora `bd68c505`: delta QA de 16 archivos de tablero/hoja/pesadas/reparto y pruebas; dos conflictos en HMI/standalone conciliados con contexto T1 y comportamientos QA existentes. Se recuperó la CSP cerrada de NET-08. Preserva Data, scripts P07 y frescura; no se copió indiscriminadamente árbol NET-09 ni lockfile publicador.
- Vite añade entrada `/net09/` y ensamblador solo local: rechaza colisión de prefijo y destino no vacío. La configuración activa de Netlify continúa standalone y falla cerrado para conexión. **No hay diseño de redirecciones y cabeceras efectivas de convivencia implementado/certificado**; no desplegar el ensamblado. El origen y credencial de compilación usados fueron sintéticos de loopback, por lo que el build no es un bundle conectado utilizable.
- Excluidos por alcance: nuevas reglas funcionales de teclado/jabas/stock, activación worker o P06, funciones de identidad que no se requieren, despliegue y scripts de mutación conectada. Las diferencias de documentación Data se preservan; la documentación de coordinación se añade sin reemplazar su planificación. Los workflows históricos se conservan como referencias, no se ejecutaron remotamente.

## Integridad y pruebas

Árbol Git con 90 migraciones SQL y versiones sin duplicados. `20261128181532` y `20261128190329` conservan respectivamente blobs `bfbd2e9c74a90d271bf871be1144c847bf4fc06c` y `ae65c1016af944aa27e76f2a561afe877bb6bf6b`; `20261128194132` conserva `10298f4b0f81c6936dc1cae17468f4962b9f423d`. Es integridad local, no cotejo del historial alojado. No se ejecutó migración.

| Prueba | Resultado y límite |
| --- | --- |
| `npm ci --ignore-scripts --no-audit --no-fund` | PASS; instalación con lockfile, scripts de instalación omitidos; no acredita instalación con scripts habilitados. |
| NET-08 build aislado | PASS sobre commit de código, auditoría de módulos sin Supabase/Graph/RPC. No prueba cabeceras HTTP. |
| NET-09 build y ensamblado local | PASS sintético; assets `/net09/` y detección básica de colisión. No verifica recarga, redirects ni CSP efectiva. |
| Browser F5A / escáner | PASS sintético aislado: Auth ficticio, una RPC/acción, errores y respuesta tardía, bloqueo de red externa; escáner y propuesta histórica de cabeceras PASS. No es prueba del ensamblado nuevo ni de Auth alojado. |
| Regresiones NET-08 | PASS tablero, secuencia tras corrección, hoja, proyección, experimento, HMI y regresión estructural de vistas; no equivale a E2E operativo. |
| Transporte, ventas y worker | PASS transporte NET-09 sintético, contrato réplica y frescura P07, worker/Graph con puertos simulados y denegación offline. No acredita SQL, concesiones ni estado o ejecución alojados. |
| Lint global y fixture Deno | PASS tras añadir una declaración local de tipo para `Deno.test`, sin excluir la fixture ni cambiar su lógica. Deno ejecutó 2/2 casos con red, variables, escritura y procesos denegados; transporte simulado. |
| Terminal operativa sintética | No completada: exige entradas interactivas; fue cancelada sin datos ni operaciones reales. |
| PostgreSQL, Auth/ACL reales, expiración, revocación integral, cero/null y límites en stack desechable | No ejecutados en este corte. No lanzar workflow histórico 89→90 sin revisión/adaptación. |
| CSP, redirect, service worker, privacidad y Functions del artefacto combinado | No ejecutados. Bloqueantes: la configuración actual no habilita convivencia conectada, y el ensamblador no genera configuración de hosting. |
| CI remoto, datos comerciales y plataformas | No ejecutados por restricción. |

Las compilaciones, pruebas focalizadas y evidencias anteriores no son certificación integral ni autorización de acceso real. No hay prueba de ausencia universal de secretos o funciones ajenas en el artefacto final; requiere auditoría específica.

## Riesgos, recuperación y siguiente gate

Falta revisar semántica de conflictos con pruebas montadas, probar NET-08 y NET-09 juntos en navegador, implementar y verificar cabeceras/redirects de convivencia, aislamiento de Functions/Edge, caché/PWA y build conectado aprobado; certificar ACL, límites, revocación y SQL en entorno desechable. Revalidar tests después de cualquier cambio. La versión web para Roberto requiere autorización posterior de hosting privado, datos, acceso y recuperación.

Conservar SHA base, commit de código, diff y documentación; ante fallo parar y preservar la copia para diagnóstico. Reconstruir en otra copia desde base y cambios revisados, sin reset, clean o sobrescritura del worktree protegido. La restauración de un deploy histórico no está acreditada.

**D3.3 propuesto, aún bloqueado:** revisión independiente de los diffs, cierre de fallos/ensayos y aprobación del artefacto y convivencia; luego acordar por separado destino de integración gobernada, responsables y autorización. No hacer merge/push ni intervenir Netlify/Supabase como parte de este checkpoint.

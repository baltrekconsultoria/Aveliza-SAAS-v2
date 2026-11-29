# NET-09 F7 — paquete de entrega y revisión de integración

**Corte documental 29/11/2026.** [Matriz F6](NET09_F6_MATRIZ_Y_F7_20261129.md) y [checkpoint](NET09_F5C_REFERENCIA_ARTEFACTO_20261129.md) son las referencias de evidencia; F7 se prepara, no autoriza publicación. El operador comunicó PASS alojado de persistencia/logout en Chrome de perfil habitual autorizado, sin rutas ni nueva concesión, y verificación posterior de viewer activo, grant revocado conservado, cero grants activos y cero sesiones. No demuestra limpieza de datos comerciales previos ni descarte de respuestas tardías con datos reales.

## Decisiones pendientes

- **Data/TI — técnica y seguridad:** respuesta expresa sobre la equivalencia del negativo alojado posterior a revocación más pruebas sintéticas frente al negativo durante grant vigente, respuesta tardía y ausencia de mutaciones en el alcance definido; valorar causa de HTTP 400 Auth si afecta la operación. Pendiente; no inferir por silencio.
- **Responsable funcional:** operador comunica respuesta aparentemente favorable, como conformidad preliminar de alcance por precisar; aceptación expresa integral del alcance observado, columnas no acreditadas y escenarios no observados permanece pendiente y separada de seguridad.
- **Cierre de identidad:** desactivación auditada propuesta, sin ejecutar; comprobar antes grants y sesiones. Conservar identidad e historial.
- **D3:** convivencia, configuración, versión final, seguridad, recuperación, ventana y autorización de publicación; ninguna aceptación F6 la implica automáticamente.

La [conciliación Git completa D3.0](NET09_D3_0_PREFLIGHT_20261129.md) y su inventario sustituyen el límite de 300 archivos de la revisión inicial.

## Comparación de ramas, solo lectura

Comparación GitHub efectuada sobre referencias activas; cifras son commits relativos y pueden cambiar, por lo que se deben revalidar antes de integrar.

| Referencia | HEAD observado | Hallazgo |
| --- | --- | --- |
| `development` | `c1076d0c375d8109170eaacef6d9cd8adbce23f0` | Ancestro del HEAD NET-09, 471 commits detrás de implementación; comparación de archivos devuelve 300 entradas, por lo que no es un inventario completo ni un cambio aislado. |
| `review/net09-ro-f3b-pg17` | `912a1a33f3093d9519d8604487a06fc5cb768fff` | Implementación base del draft. El build conectado y su manifiesto posterior están documentados aparte. |
| `ops/net09-identity-preflight-20261129` | `6769d602ae73d5b2ac4fbe7698279265f7881855` | 20 commits delante de NET-09; 19 archivos de documentación y herramientas operativas/QA, sin frontend ni migraciones en esa diferencia. No integrado a development. |
| `qa/f2-r7-netlify-standalone-20261124` | `bd68c50546b239f8acc8f5950177b058b156296a` | Rama con auto publishing históricamente ON: divergente de development (109 delante, 12 detrás), y divergente de NET-09 (NET-09 379 delante y 5 detrás). No tocar ni fusionar sin coordinar efecto de publicación. El deploy NET-08 publicado se identificó con código `7ec4db6`, no se debe confundir automáticamente con el HEAD de rama. |
| `review/net09-persist07-integrated-20261128` | `55aea0dcd5d8784455a7cafaf1237f998b8be01e` | Divergente de NET-09: NET-09 30 commits propios, Data 71; ancestro común `98c4401030b91ae088392c14408ecb81c48cfed0`. No alterar la planificación independiente Data. |

Las comparaciones NET-09/Data devuelven 76 y 34 rutas respectivamente, con dos rutas modificadas por ambos desde el ancestro: `supabase/migrations/20261128181532_persist07_sales_order_replica.sql` y `20261128190329_persist07_worker_control.sql`; sus blobs coinciden byte a byte en ambos HEAD: `bfbd2e9c74a90d271bf871be1144c847bf4fc06c` y `ae65c1016af944aa27e76f2a561afe877bb6bf6b`. Son el mismo contenido presente en ambos historiales, no dos migraciones a instalar. NET-09 contiene además `20261128194132_net09_ro_f3d_candidate.sql`, blob `10298f4b0f81c6936dc1cae17468f4962b9f423d`, ausente en el corte Data consultado; fue instalada según F5B, por lo que no se debe reaplicar, renumerar ni sustituir con versiones antiguas archivadas bajo docs. El cotejo de nombres y blobs no equivale a una prueba de merge, unicidad total o validación del historial alojado actual.

La rama publicadora usa build standalone `dist-qa-standalone`, redirect general y CSP `connect-src 'none'`; NET-09 usó entrada/build aislados y una propuesta de CSP con Supabase. Sus `netlify.toml` tienen blobs distintos. No sustituir el sitio completo por el standalone NET-09 ni asumir convivencia de rutas, Auth, cabeceras, build y Functions; comparar diseño y comportamiento efectivo en D3. `package.json` también difiere. Los tres documentos globales de coordinación tienen vida propia y deben reconciliarse semánticamente, sin borrar avances de Data. No se ha hecho merge-tree ni se afirma ausencia de conflictos textuales.

## Secuencia propuesta para integración definitiva

1. Registrar por separado las aceptaciones técnica/seguridad y funcional; si se rechaza equivalencia, acordar una ventana adicional y autorización específica, sin reactivar la concesión anterior.
2. Revalidar heads, trabajo local y datos de catálogo/migraciones por lectura; acordar responsable de integración con Data/TI, sin modificar su roadmap. Inspeccionar diferencias completas y ensayo de merge en copia aislada solo cuando se acuerde. Preservar blobs compartidos, migración NET-09 instalada y versiones existentes; nunca usar repair para simular aplicación.
3. Preparar una propuesta revisable hacia `development` que separe código funcional, herramientas operativas y documentos; evitar incorporar automáticamente los 471 commits o cambios P07 no aceptados. Resolver duplicaciones por contenido y propósito, no renombrar migraciones instaladas. Ejecutar pruebas focalizadas y CI relevante sobre el candidato integrado; verificar dependencias y TypeScript global pendiente.
4. Construir y certificar un candidato de convivencia que mantenga NET-08 y NET-09 en sus rutas y alcances correctos; documentar identidad de código/artefacto y variaciones respecto al draft probado. No activar auto publishing ni cambiar rama de publicación sin ventana coordinada.
5. **D3 separado:** aprobación técnica de seguridad y funcional; revisión de Netlify, CSP/headers/redirects, privacidad donde corresponda, Functions/Edge, Auth y permisos; smoke positivo/negativo autorizado, sin escritura comercial no aprobada. Revisar el deploy actual y mecanismos de recuperación antes de intervenir.
6. Definir responsable, modo y referencia de recuperación, verificar que sea practicable y ensayar en perímetro autorizado. La referencia NET-08 no demuestra una restauración ensayada. Solo con autorización explícita ejecutar publicación y verificaciones posteriores; ante desviación parar y aplicar recuperación aprobada. No confundir READY, merge o F6 con GO productivo T2.

## Próximos frentes existentes del roadmap

- Data/PERSIST-07 sigue su ruta independiente: C3 certificación final, C5b carga piloto/conciliación solo autorizada y C6 programación/consumo tras baseline y frescura. No activar worker por este paquete.
- Integración operativa T2: contratos y fuentes de compras/recepción, pesadas y despacho, y reparto T2; no convertir rutas T1 ni cantidades comerciales en stock físico. Prioridad y aceptación funcional se ratifican con responsables.
- Seguridad SEC-01 y revisión de tipos/CI globales permanecen independientes. GO operativo general requiere permisos, concurrencia, rollback, datos autorizados y aceptación de extremo a extremo.

No se fusionaron ramas ni se modificaron aplicaciones, migraciones, Netlify, P06 o P07 al preparar este informe; los cambios documentales se publicaron en coordinación. Visor de prueba continúa activo hasta decisión separada de cierre; el procedimiento de desactivación auditada permanece preparado y no ejecutado.

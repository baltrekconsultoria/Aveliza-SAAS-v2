# Roadmap de Aveliza

## NET-09 F6 / F7 — corte 29/11/2026

F6 cuenta con recorrido positivo, denegaciones posteriores a revocación y persistencia/logout alojados comunicados PASS, sin grants activos ni sesiones. La prueba negativa durante grant vigente quedó no concluyente; limpieza de datos comerciales y respuesta tardía reales mantienen límites. Conformidad funcional preliminar comunicada, alcance por precisar; aceptación técnica de seguridad y aceptación funcional integral pendientes por separado. [Preflight documental D3.0](f2/NET09_D3_0_PREFLIGHT_20261129.md) preparado; D3 bloqueado. Ver [matriz F6](f2/NET09_F6_MATRIZ_Y_F7_20261129.md) y [entrega F7 y revisión de integración](f2/NET09_F7_ENTREGA_INTEGRACION_20261129.md). F6 integral no está aprobado; F7 no promueve el draft y D3 sigue separada. P07 cerrado, P06 OFF y SEC-01 independiente. Las secciones fechadas inferiores son históricas cuando difieran.

**Corte de coordinación: 28/11/2026.** Priorizar cierre incremental y una sola coordinación de cambios productivos. Ver [estado actualizado](PROJECT_STATUS.md). Las autorizaciones de PERSIST-07 y NET-09 son independientes.

## F5C/F6 — cierre 28/11/2026

F5B conciliado en Git; F5C build local y escáner focalizado PASS, scripts publicados en 912a1a33f3093d9519d8604487a06fc5cb768fff. Data autoriza reutilizar Netlify existente; previews Private y preview anterior denegado sin sesión; NET-08 publicado, auto publishing ON. Siguiente preparación draft local, coordinación estabilidad, comprobar protección/cabeceras y aislamiento del draft antes de altas/grants/F6. No deploy ni concesiones ejecutados; P07 cerrado, P06 OFF, D3 separada, SEC-01 backlog. Artefacto regenerable; cuota restante comunicada 17%.

## F5B — instalación y postflight PASS 28/11/2026

Aplicación exclusiva de 20261128194132 por operador, ambos gates postflight PASS, SELECT independiente 90 versiones y MD5 esperado, cero perfiles/concesiones, worker cerrado, 77/77 claves Advisors sin altas/bajas. Cierre técnico F5B; pendiente publicar cierre y conciliar archivo formal exacto desde Codex. Siguiente F5C/F6 con autorización de identidad/recursos/hosting, D3 separada, P07 cerrado. SEC-01 independiente.

## F5B — dry-run PASS 28/11/2026

Corte 90, CLI 2.117.0, única candidata 20261128194132, salida 0 comunicada por operador. SELECT posterior confirma 89 y worker cerrado. Próximo: decisión de aplicación exacta y postflight con ventana/recuperación vigentes; no instalación automática. SEC-01 backlog independiente de auditoría de configuración Edge/pilotos y mínimos privilegios; no cambios autorizados por el registro. Reevaluar cualquier hallazgo material. Mantener P06 OFF, P07 cerrado y D3 separado.

## F5B — revisión exacta 28/11/2026

Exposición Data API confirmada por operador; SQL exacto de columnas/triggers ejecutado, Advisors 77/77 claves sin deriva. P06 cierre histórico recuperado y barreras SQL actuales OFF; valores Edge y allowlists aún no atestiguados, alcance TEMP/TRIGGER pendiente dictamen. No dry-run/instalación todavía. HEAD Codex 0c9d251a1ccdef2937066770982e9d031ad49cd8.

## F5B — avance 28/11/2026

Gate y migration list PASS comunicados, excepción sin respaldo aceptada por Data según respuesta al operador; recuperación coordinada con Data, sin garantía de restauración. Referencia individual saneada Advisors disponible en rama de coordinación. Pendientes exposición y runtime, revisión de columnas, dry-run único, aplicación y postflight. Mantener cierre P07 y planificación independiente. No repetir QA.

## F5B — 28/11/2026

Diagnóstico administrativo SELECT favorable; falta conexión del instalador, gate, dry-run, revisión completa de configuración/exposición y cierre de recuperación. Data declara ausencia de cambios y worker desactivado; solicita omitir respaldo inexistente. La excepción no constituye mecanismo de recuperación. Registrar aceptación y responsable explícitos, preferir respaldo privado verificable si viable. No instalar todavía. Mantener F5A y F3D certificados; no repetir QA.

## C4 — autorización general comunicada, 28/11/2026

Proceder directamente sobre producción, sin repetir QA ya certificada, según respuesta de Data comunicada por el operador. Orden preferente NET-09 y luego PERSIST-07; delegación operativa general, no omisión de controles. F5B preflight/dry-run y, solo con ventana exclusiva y recuperación acreditadas, instalación/postflight. F5C/F6 requieren identidad, recursos, vencimiento y sitio expresamente delimitados. No activar worker durante cambio de esquema; cerrar certificación P07.3B.5C.1E.4 antes de primera página. D3 separada, sin scheduler hasta conciliación. Mantener las secciones anteriores como evidencia histórica.

## Actualización F5A — 28/11/2026

F5A (preparación local de C5a) completada en el alcance ensayado. [Paquete operativo](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/6b3ea827f9c473afc024e70f9bd8f0ea35b8735d/docs/f2/net09-ro/F5A_PAQUETE_OPERATIVO.md), [guion F6](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/6b3ea827f9c473afc024e70f9bd8f0ea35b8735d/docs/f2/net09-ro/F6_GUION_CERTIFICACION.md), [CI frontend](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46187525554) SUCCESS; HEAD `6b3ea827f9c473afc024e70f9bd8f0ea35b8735d`. D2 enviada a Data por el operador; respuesta pendiente. C4 sigue abierto: no iniciar F5 conectado sin autorización, ventana y controles de parada. No generar nueva fase local sin cambio material. F5A no certifica hosting efectivo ni canal de alta alojado. TypeScript global pendiente en fixture Deno P06: resolver antes de integración general y revisar gate de CI antes de D3; tipos focalizados PASS. C3 sigue independiente bajo Data; coordinar orden, no bloquear su avance indefinidamente.

## Actualización F3D.1 — 28/11/2026

C1 y C2 cerrados en el alcance certificado; C2 equivale a F3D/F3D.1 (no repetir). C3 permanece a cargo de Data y C4 es el siguiente hito de NET-09. [Solicitud D2](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/7ee8a9d0e9dd5c830b589f061a34aff283e6867d/docs/f2/net09-ro/F3D1_SOLICITUD_D2.md) lista para presentar, aún no concedida. Priorizar NET-09 antes de activar P07 si ambas ventanas pueden coordinarse; no bloquear Data indefinidamente. Confirmar responsable de instalación/recuperación, ventana, estrategia de respaldo y recuperación, identidad, recursos, vencimiento y sitio aislado; autorización expresa y controles de parada antes de cualquier acción correspondiente. Preflight, dry-run, postflight, F5/F6 y D3 no ejecutados. No repetir certificaciones sin cambio material.

## Plan vigente de convergencia

| Orden / frente | Actividad | Criterio de cierre |
|---|---|---|
| C1 — NET-09 / Data (PASS) | Conciliación del corte remoto de ambos trabajos; preservar 89 migraciones canónicas, no aplicar versiones reservadas antiguas | Historial exacto y blobs, comparación de ramas y conflictos, sin merge de ramas activas ni despliegue |
| C2 — NET-09 (PASS F3D/F3D.1) | Adaptar únicamente la precondición de historial a la base real; revisar nuevas RPC, roles, RLS, worker_control y Edge P07 | Nueva versión asignada por CLI posterior a la última migración, hash nuevo, prueba de 89→90 en PG17 desechable; gate rechaza historial distinto, rollback/desactivación/recuperación, denegación NET-09 en vías nuevas y regresiones afectadas |
| C3 — Data / PERSIST-07.3B.5C.1E.4 | Certificación final previa a activar | Evidencia de concurrencia, recuperación, CAS/replay, límites y parada; retención documentada sin borrado automático; preflight actualizado; no cambiar flag ni grants por inferencia |
| C4 — TI | Coordinar ventana exclusiva y orden efectivo. Si cambia el catálogo o las migraciones después de C2/C3, recertificar diferencial antes de ejecutar | D2 NET-09 y autorización de activación/carga P07 diferenciadas; responsable, alcance, hash, recuperación, parada y procedimiento exactos |
| C5a — NET-09 F5/F6 | Solo con D2: migrador normal, dry-run de una única pendiente, postflight, nuevas identidades individuales net09_viewer sin rol operativo temporal, concesiones ruta/compra con vencimiento, prueba real acotada, hosting conectado aislado y borrador | Sin discrepancias ACL/RLS, versiones, advisors ni datos fuera de ámbito; una RPC por página y una por selección; denegación y revocación; NET-08 intacto |
| C5b — Data 3B.5C.2/5D | Solo con autorización: carga piloto de una página, cabeceras completas, detalles completos, conciliación | Cursores/recibos recuperables, duplicados y ausentes gestionados; no publicar snapshot parcial como completo; no scheduler aún |
| C6 — Data 3B.6/7 | Programación cada 5 min y consumo de pedidos SaaS | Baseline y conciliación conformes, publicación consistente y bloqueo server-side de nuevas operaciones dependientes al superar 15 min; contrato y aceptación |
| C7 — NET-09 F7 | Promoción del artefacto exacto certificado | D3 separada, aceptación funcional, smoke y rollback; no implica GO operativo T2 |

C2 finalizado; C3 puede continuar mientras se coordina C4; C5a y C5b se ejecutan serialmente bajo coordinación TI. No activar worker mientras se modifica esquema compartido. Si Data instala otra migración, actualizar preflight NET-09 y verificar de nuevo. El umbral de 15 minutos se refiere a ventas, no al lector de rutas/compras T1; medir frescura coherente de ambas listas y no el último intento (propuesta a ratificar). Mantener datos y bundles privados fuera de Git; registrar en GitHub SHA, hash, run, alcance de prueba, resultado, pendiente y responsable en cada corte. Las decisiones de retención y autorización se documentan por Data/TI, no se extrapolan desde una captura.

## Metodología
- GitHub es fuente de verdad de código, planning y evidencias; catálogo alojado de solo lectura para estado efectivo.
- Chat NET-09 mantiene metodología Codex local + revisión independiente + CI; chat SharePoint/Supabase mantiene el control de PERSIST-07. Usar un hilo de coordinación para las ventanas; no duplicar desarrollo.
- Priorizar pruebas diferenciales y entregables ejecutables, no repetir pruebas de código idéntico. Sin cambios remotos de producción en el corte de documentación.
- Mantener NET-08 y SP-12 en sus estados previos. No merge ni publicación implícita.

---

## Roadmap histórico del 26/11/2026 (conservado como registro)


**Corte de evidencia: 26/11/2026.** La secuencia prioriza dependencias que bloquean el GO operativo T2. Consultar [estado](PROJECT_STATUS.md), [decisiones funcionales](FUNCTIONAL_DECISIONS.md) y [continuidad](HANDOFF.md).

## Fase 1 · Base operativa Compras y T1

| Frente | Estado al corte | Dependencia / criterio de cierre |
|---|---|---|
| Compras y T1 | Evolución de T1 permanece en \`development\`; los cambios de kilometraje/PostHog y release tienen su propia integración. | Conciliar SHA, migraciones y regresión T1 en el corte final. No mezclar pedidos de venta T2 con compras T1. |
| Rutas T1 | Rutas existentes representan abastecimiento T1. | No convertirlas automáticamente en reparto T2. |

## Fase 2 · GO operativo T2

| Frente | Estado al corte | Próximo criterio |
|---|---|---|
| SharePoint → réplica operacional | ADR 0008 aceptado: SharePoint/Power Apps es la fuente comercial oficial; Supabase conserva la copia operacional. Graph Delta offline PASS en Aveliza. | Recibir SHA/contrato de la aplicación independiente; acreditar identidad y grant read-only del runtime Aveliza antes de conectarlo. |
| Pedidos de Venta · mapping | Contrato puro Graph → raw → mapper → issues implementado y validado offline. | Cerrar semántica de cantidades, elegibilidad, asociación, eliminaciones y frescura con Data/funcional. |
| Pedidos de Venta · persistencia | **PERSIST-07.3B.3.1 PASS**: modelo SQL de 11 tablas, RLS/FORCE RLS, RPC, versiones, cursores independientes, recibos idempotentes, tombstones, overrides y auditoría. PostgreSQL 17 desechable. | Revisar la matriz funcional, retención y DTO del worker. Crear migración formal aditiva con Supabase CLI; después probarla en CI desechable. No aplicar aún en Cloud. |
| Sync worker Graph | No implementado en el runtime Aveliza. | Consumir Graph sólo server-side, validar identidad/grant, mantener cursor privado y llamar RPC de sincronización con idempotencia y recuperación. |
| Auth / permisos de lectura | Modelo offline prueba sesión y perfil activo; lectura inicial permite administrator/buyer. | Ratificar roles definitivos por módulo y ejecutar PostgREST con sesión real. Chofer, QA Viewer, T1 Programmer e inactivos quedan denegados por la política inicial. |
| Despacho / recepción / pesadas / reparto | PERSIST-06/07 y contratos operativos probados en CI desechable. No hay operación productiva inicializada. | Integrar los datos comerciales y operativos sin confundir pedidos de venta, compras T1, stock físico ni rutas T1. |
| Compras y recepción T2 | Fuente de compra/línea elegible, relación a lote y criterios de recepción aún no cerrados. | Resolver el contrato mínimo con Compras/funcional para el primer flujo; no importar historia T1 ni inferir stock. |
| Mi reparto T2 | Fuente de rutas, paradas y destinatarios T2 pendiente de ratificación. | Definir el contrato mínimo sin reutilizar rutas T1. |
| Netlify / frontend | El otro programador reportó una publicación Fase 2; URL, deploy ID, SHA y smoke test no están verificados en este corte. | Recibir el identificador exacto y verificar versión, Auth y conexión contra el backend correspondiente. Un frontend READY no certifica persistencia. |
| Release / GO | No aprobado. | Aceptación integral, datos autorizados, Auth real, escrituras atómicas, recarga, concurrencia, permisos, regresión T1, respaldo/restauración, rollback y aprobación funcional. |

## Secuencia acelerada

1. **Cerrado:** Graph Delta offline y modelo SQL de réplica en PostgreSQL 17 desechable.
2. Revisar con funcional/Data los permisos de lectura, semántica comercial, frescura, retención y correcciones locales.
3. Preparar migración formal con \`supabase migration new\`; revisar diferencias con el catálogo actual y probarla en CI desechable. No usar la fixture como migración.
4. Implementar el worker server-side Graph en el runtime Aveliza, sin modificar la rama ni el lector del otro programador.
5. Aplicar la migración sólo con autorización de ventana, respaldo y rollback; validar catálogo y advisors.
6. Conectar la lectura RPC al frontend y completar Auth/PostgREST real.
7. Integrar las fuentes mínimas de recepción y reparto, ejecutar aceptación integral y hacer el corte general autorizado sin piloto productivo.

## Restricciones de GO

- Mantener el proyecto Supabase compartido actual; no crear un staging cloud adicional.
- No modificar las Edge Functions SharePoint activas ni la rama del otro programador.
- No mezclar \`SYNTHETIC_QA\` con \`PRODUCTIVE\`.
- No conceder permisos globales ni reactivar duties/grants históricos vencidos.
- No escribir cambios comerciales desde Aveliza a SharePoint.
- No inferir stock físico por ausencia de registros o por cantidades comerciales.
- No activar gates ni desplegar una migración antes de cerrar los controles de seguridad y reversión.

# Roadmap de Aveliza

**Corte de evidencia. 26/11/2026.** La secuencia sigue dependencias verificables. Consulta [estado](PROJECT_STATUS.md), [decisiones](FUNCTIONAL_DECISIONS.md) y [continuidad](HANDOFF.md).

## Fase 1 · Base operativa de Compras y T1

| Hito | Estado al corte | Dependencia y criterio de cierre |
| --- | --- | --- |
| Modularización de la aplicación | Completada según AI_CONTEXT en su alcance histórico. | Sin reabrir salvo regresión. |
| Línea operativa Compras → T1 → Chofer | Evolución de T1 en development. | Conciliar release y QA del entorno antes del GO integral. |
| Discrepancias históricas | Pendientes de conciliación funcional/operativa. | Revisar sólo si afectan el corte T1/T2. |

## Fase 2 · GO operativo T2

| Frente | Estado al corte | Próximo criterio |
| --- | --- | --- |
| SharePoint → réplica operacional | ADR 0008 aceptado: SharePoint es fuente comercial; Supabase conserva copia operacional. Graph Delta tiene PASS offline en Aveliza. Otro programador certifica aplicación independiente, búsqueda/asociación y su integración con Fase 2. | Recibir SHA y contrato certificado; no duplicar su lector ni tocar su rama. Acreditar que el runtime que use Aveliza tiene identidad y grant read-only propios antes de conectar. |
| Pedidos e incidencias | Contrato puro de réplica 3B.3 implementado; CI pendiente. | Cerrar CI y revisar retención, revisiones, tombstones, overrides y frescura. Después diseñar migración/RLS/RPC aditiva. |
| Compras y recepción T2 | T1 existe, pero no es pedido de venta. Fuente de compra/línea elegible y vínculo con lote/recepción por confirmar. | Cerrar únicamente el contrato que bloquea la primera operación de recepción/pesada. No importar historia T1 ni inferir stock. |
| Mi reparto T2 | Rutas T1 no son route_runs T2. Fuente de ruta/paradas/destinatarios por confirmar. | Cerrar contrato mínimo de reparto para el flujo operativo inicial; no copiar rutas T1. |
| Auth y permisos | Supabase tiene 42 usuarios Auth y 42 perfiles activos en el corte consultado; los roles actuales son administrator, buyer, driver, qa_viewer y t1_programmer. | Probar login real desde el frontend, sesión, perfil activo, autorización por módulo/contexto, revocación y denegación. Auth existente no equivale a GO. |
| Persistencia y transacciones | Esquemas P06/P07 instalados y probados en CI desechable. En Supabase compartido hay 2 cargas T2, 0 stock, 0 demanda, 0 reservas; gates RO/RW/evidence OFF. No hay tablas de réplica de pedidos. | Implementar scope PRODUCTIVE separado, tablas de réplica y operaciones transaccionales idempotentes. Mantener gates cerrados hasta aceptación. |
| Frontend / Netlify | El reporte del otro programador indica Fase 2 actualizada publicada en Netlify y avisada al funcional. | Verificar URL, deploy ID, SHA, variables y smoke test antes de considerar esa versión candidato operativo. No inferir backend persistente por deploy frontend. |
| Release / GO | No aprobado. | Un único corte integral: Auth real, datos autorizados, escrituras atómicas, recarga/sesión, concurrencia, trazabilidad, regresión T1, rollback y aceptación funcional. Apertura general para usuarios elegibles, sin piloto productivo. |

## Orden acelerado

1. Cerrar CI del contrato 3B.3 y revisar cualquier fallo.
2. Continuar Auth/permisos y el diseño de réplica en paralelo con la certificación Graph del otro programador.
3. Recibir SHA/contrato Graph y conectar el worker server-side sólo cuando la identidad/grant de ese runtime estén acreditados.
4. Materializar modelo de réplica, cursors, issues y overrides con RLS/RPC; no guardar cursores en navegador.
5. Cerrar fuentes mínimas de recepción y reparto que necesite el primer flujo operativo; inventario físico sólo con acta o certificado válido.
6. Integrar frontend, ejecutar aceptación integral y publicar/activar en un único corte autorizado.

## Restricciones de GO

- No crear un proyecto staging Supabase diferente.
- No modificar las Edge Functions SharePoint activas ni la rama del otro programador.
- No mezclar SYNTHETIC_QA con PRODUCTIVE.
- No conceder permisos globales ni reutilizar duties/grants vencidos.
- No escribir cambios comerciales desde Aveliza a SharePoint.
- Netlify y Supabase son despliegues separados; un frontend READY no certifica persistencia ni Auth real.

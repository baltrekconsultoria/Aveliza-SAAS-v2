# Roadmap de Aveliza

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

# Handoff · GO operativo F2/T2

| Campo | Referencia |
|---|---|
| Última actualización | 26/11/2026 |
| Responsable | TI / Alexis Casas; frentes externos coordinados con sus responsables |
| Rama | \`feat/f2-t2-persistence-foundation-20261125\` |
| SHA de evidencia SQL | \`7ca5b900b3374fbb89bad4dd514ea60aeba7d76c\` |
| PR | #53 Draft hacia \`qa/f2-t2-standalone-consolidated-20261125\` |
| Entorno | Supabase compartido actual; PostgreSQL 17 desechable para CI |
| Último hito | PERSIST-07.3B.3.1 PASS: modelo SQL de réplica, RLS, RPC y aceptación transaccional en PostgreSQL desechable |
| Bloqueos | Migración formal no creada/aplicada; worker Graph Aveliza no conectado; matriz final de roles/overrides, retención y SLA pendientes; Auth/PostgREST alojado no certificado |
| Siguiente acción | Revisión funcional/seguridad del modelo; luego PERSIST-07.3B.3.2: migración formal aditiva y prueba desechable |
| Autorizaciones | Sin DDL/DML remoto, grants, secrets, deploy ni activación por este handoff |

## Decisión arquitectónica aceptada

SharePoint Lists alimentadas por Power Apps son la fuente comercial oficial de Pedidos de Venta. Supabase conserva una copia operacional permanente para Aveliza. Las modificaciones comerciales continúan en SharePoint; Aveliza no escribe al origen. Las correcciones locales futuras serán overrides auditados y separados del payload original.

## Evidencia implementada

- ADR 0008 actualizado.
- Graph Delta offline PASS en Aveliza.
- Proyección pura de réplica Graph → raw → pedidos/incidencias.
- Modelo SQL desechable de 11 tablas: ejecuciones, cursores, estado de baseline, cabeceras/detalles, versiones, incidencias, recibos idempotentes, overrides y eventos de auditoría.
- RPC de sincronización server-side y RPC de lectura para perfiles administrator/buyer en la fixture.
- RLS y FORCE RLS; roles internos NOLOGIN/NOBYPASSRLS; separación PRODUCTIVE/SYNTHETIC_QA.
- Pruebas de replay, conflicto de hash, cursor obsoleto, rollback, tombstone, historial, denegación de roles y auditoría append-only.
- GitHub Actions PERSIST-01..05, PERSIST-06, Graph Delta offline y modelo SQL PASS.

## Reparto de responsabilidades

- Otro programador: certificar la aplicación independiente Graph, búsqueda/asociación cabecera-detalle, integración SharePoint/Fase 2 y Compras T1. No modificar su rama ni duplicar su lector.
- Este frente: persistencia Supabase, migración, worker Aveliza, Auth/permisos, integración operativa, aceptación y GO.
- Coordinación: recibir SHA, contrato de datos, evidencia de identidad/grant y alcance de la aplicación independiente.

## Siguiente secuencia

1. Ratificar roles de lectura, campos de override, retención de raw/versiones y SLA de frescura.
2. Crear la migración formal con \`supabase migration new\`; revisar catálogo alojado y dependencias antes de probar en CI.
3. Implementar worker server-side Graph que mantenga cursores privados y use las RPC de ingestión.
4. Aplicar la migración al proyecto compartido sólo con autorización, respaldo y rollback.
5. Probar Auth/PostgREST real y lectura desde frontend; validar que raw y cursores no se exponen.
6. Integrar fuentes mínimas de recepción/reparto, completar aceptación integral y preparar GO general sin piloto productivo.

## Restricciones

No crear otro proyecto Supabase. No modificar las Edge Functions SharePoint activas ni la rama del otro programador. No mezclar QA y PRODUCTIVE. No reactivar permisos históricos vencidos. No escribir cambios comerciales desde Aveliza a SharePoint. No activar gates ni declarar GO por el solo PASS de CI desechable.

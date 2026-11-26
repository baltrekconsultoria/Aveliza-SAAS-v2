# Handoff · GO operativo F2/T2

| Campo | Referencia |
|---|---|
| Última actualización | 26/11/2026 |
| Responsable | TI / Alexis Casas; otros frentes coordinados con sus responsables |
| Rama y SHA | \`feat/f2-t2-persistence-foundation-20261125\`; corte base \`823bb76c996095a371c5241335c4c3d6f6802c77\` |
| Entorno | Supabase compartido actual; CI usa PostgreSQL desechable. Netlify Fase 2 reportado por otro programador, deploy/SHA aún por verificar |
| Último hito validado | PERSIST-07.3B.2 Graph Delta offline PASS; decisión SharePoint fuente / Supabase réplica confirmada |
| Bloqueos | Graph conectado en runtime Aveliza no acreditado; CI 3B.3 pendiente; Auth frontend real y permisos efectivos pendientes; réplica aún no tiene tablas; fuentes de recepción y reparto T2 incompletas |
| Siguiente acción | Cerrar CI 3B.3; luego diseñar migración aditiva de réplica con RLS/RPC y transacción cursor+snapshot |
| Autorizaciones | No DDL/DML, grants, secrets, deploy ni activación por este handoff |

## Reparto de responsabilidades

- Otro programador: certificar Graph, búsqueda/asociación cabecera-detalle, integración SharePoint/Fase 2 y Compras T1. No modificar esta rama.
- Este frente: contrato de réplica, persistencia Supabase, Auth/permisos T2, integración operativa, aceptación y GO.
- Coordinación: recibir SHA, contrato de datos, semántica de Graph, evidencias y alcance de Compras T1.

## Decisión aceptada

SharePoint es fuente comercial de los Pedidos de Venta. Supabase guarda una copia operacional permanente. Las modificaciones comerciales siguen ocurriendo en SharePoint. Aveliza no escribe al origen; sus overrides futuros quedan separados y auditados.

## Próximo trabajo

1. Ejecutar CI del contrato 3B.3 y corregir fallos.
2. Revisar semántica de cantidades, elegibilidad, retención raw, tombstones y frescura.
3. Diseñar el esquema lógico y migración aditiva sin aplicarla todavía.
4. Implementar sync worker server-side, cursores por lista y transacción atómica de página/cursor.
5. Completar Auth, permisos, pruebas de escritura y lectura real.
6. Preparar release y GO integral en un corte autorizado.

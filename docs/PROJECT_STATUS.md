# Estado del proyecto Aveliza

**Corte de evidencia: 26/11/2026.** Este estado describe el candidato F2/T2 y el proyecto Supabase compartido. No equivale a GO productivo.

## Referencias de integración

- Repositorio: \`baltrekconsultoria/Aveliza-SAAS-v2\`.
- Rama candidata: \`feat/f2-t2-persistence-foundation-20261125\`.
- PR #53 permanece Draft hacia \`qa/f2-t2-standalone-consolidated-20261125\`.
- \`development\` no se modificó ni se integró esta rama.
- El SHA de evidencia SQL PERSIST-07.3B.3.1 es \`7ca5b900b3374fbb89bad4dd514ea60aeba7d76c\`; los commits documentales posteriores conservan la misma evidencia de ejecución.

## Validación CI

| Frente | Resultado | Alcance |
|---|---|---|
| PERSIST-01..05 | PASS | Contratos aislados, sin deploy |
| PERSIST-06 | PASS | PostgreSQL desechable |
| PERSIST-07.3B.2 Graph Delta | PASS offline | Módulo y contratos offline; no certifica runtime Graph conectado |
| PERSIST-07.3B.3 proyección de réplica | PASS offline | Proyección pura Graph → raw → pedidos/incidencias |
| PERSIST-07.3B.3.1 modelo SQL | **PASS** | 11 tablas, RLS/FORCE RLS, RPC, cursores, idempotencia, rollback, versiones, tombstones, overrides y auditoría en PostgreSQL 17 desechable |

Evidencia específica: [PERSIST-07.3B.3.1 SQL model](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680352).

## Supabase compartido — SELECT-only

Proyecto actual: \`tvwjtuotawpamkgtiote\`, PostgreSQL 17.6.1.147, estado ACTIVE_HEALTHY.

| Indicador | Observado | Interpretación |
|---|---:|---|
| Auth users / profiles | 42 / 42 | Las cuentas existen; no certifica login frontend ni permisos operativos |
| Profiles administrator / buyer / driver / qa_viewer / t1_programmer activos | 4 / 4 / 30 / 1 / 3 | Roles actuales; no conceder T2 por rol solamente |
| RPC públicas P07 preexistentes | 8 | No son las RPC de réplica de pedidos creadas en la fixture |
| Cloud read / write / evidence | OFF / OFF / OFF | Gates P06 siguen cerrados |
| P06 active bindings / admissions / write admissions | 0 / 0 / 0 | Sin admisiones vigentes |
| T2 loads / stock / demand / reservations | 2 / 0 / 0 / 0 | Las dos cargas no acreditan operación ni inventario |
| P06 Cloud loads / lots / routes | 2 / 0 / 0 | Sin lotes ni rutas operativas |
| Tablas de réplica SharePoint | Ninguna identificada | El modelo nuevo aún no está instalado en Cloud |

El modelo SQL nuevo y sus cuatro wrappers de prueba existen sólo en el entorno PostgreSQL desechable de CI. No se crearon tablas, funciones, grants, políticas, secretos ni migraciones en Supabase alojado durante PERSIST-07.3B.3.1.

## Estado por frente

| Frente | Implementación / validación | Despliegue | Bloqueo actual |
|---|---|---|---|
| SharePoint → Supabase | ADR 0008 aceptado; Delta offline PASS; réplica SQL desechable PASS | Sin worker conectado | Identidad/grant del runtime Aveliza, SLA y certificación Graph |
| Pedidos de Venta | Cabeceras, detalles, versiones, issues, cursores, overrides y RPC modelados | No migrado | Revisión funcional, retención y migración formal |
| Auth / lectura | Prueba desechable permite administrator/buyer y deniega otros perfiles | Sin E2E alojado | Ratificar matriz y validar PostgREST/Auth real |
| Despacho / recepción / reparto | Contratos P06/P07 y CI desechable PASS | Gates OFF | Fuentes operativas y permisos efectivos |
| Compras / recepción T2 | Fuente T1 no equivale a pedido de venta | No iniciado en producción | Fuente de compra/línea y vínculo a lote por confirmar |
| Reparto T2 | Rutas T1 excluidas del modelo de reparto T2 | No iniciado en producción | Fuente de rutas/paradas/destinatarios |
| Netlify / frontend | Otro programador reportó publicación Fase 2 | No verificado en este corte | URL, deploy ID, SHA y smoke test |
| GO operativo | No aprobado | No activado | Aceptación integral, respaldo, rollback y aprobación funcional |

## Guardias

- No aplicar la fixture SQL ni copiarla a \`supabase/migrations\`.
- No crear tablas, migraciones, grants o funciones en Cloud sin revisión y autorización.
- No habilitar PRODUCTIVE por sustitución masiva de literales QA.
- No reactivar duties/grants históricos.
- No exponer raw payload, cursores Graph ni credenciales Microsoft al navegador.
- No escribir cambios comerciales desde Aveliza a SharePoint.
- No inferir stock físico ni convertir rutas T1 en rutas T2.
- No activar gates hasta completar Auth, permisos, datos, pruebas integrales y reversión.

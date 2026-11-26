# Estado del proyecto Aveliza

**Corte de evidencia. 26/11/2026.** Estado del candidato de persistencia T2 y del entorno compartido. No equivale a GO productivo.

## Candidato GitHub

- Repositorio: \`baltrekconsultoria/Aveliza-SAAS-v2\`.
- Rama: \`feat/f2-t2-persistence-foundation-20261125\`.
- SHA base del corte documental: \`823bb76c996095a371c5241335c4c3d6f6802c77\`.
- PR #53 continúa Draft hacia \`qa/f2-t2-standalone-consolidated-20261125\`; no se integra a development.
- PERSIST-01..05, PERSIST-06 y PERSIST-07.3B.2 offline aparecen SUCCESS en SHA 823bb76. El nuevo contrato 3B.3 requiere su propio CI antes de declararse validado.

## Estado de entorno Supabase compartido — SELECT-only, 26/11/2026

Proyecto existente, estado ACTIVE_HEALTHY, PostgreSQL 17.6.1.147.

| Indicador | Observado | Interpretación |
|---|---:|---|
| Auth users / profiles | 42 / 42 | Cuentas y perfiles existen; no acredita login frontend ni autorización operativa |
| Profiles activos administrator / buyer / driver / qa_viewer / t1_programmer | 4 / 4 / 30 / 1 / 3 | Roles registrados; no conceder permisos T2 por rol solamente |
| P07 public RPC wrappers | 8 | No equivale a autorización ni habilitación de gates |
| Cloud read / write / evidence | OFF / OFF / OFF | Operaciones productivas permanecen cerradas |
| P06 active bindings / admissions / write admissions | 0 / 0 / 0 | No hay admisiones vigentes |
| T2 loads / stock / demand / reservations | 2 / 0 / 0 / 0 | Las dos cargas existentes no acreditan stock ni operación comercial |
| P06 Cloud loads / lots / routes | 2 / 0 / 0 | Sin lotes/rutas operativas |
| Tablas de réplica SharePoint / pedidos | Ninguna identificada | El modelo persistente de pedidos aún no está materializado |

No se ejecutó DDL/DML, migración, grant, cambio de secreto, despliegue ni activación en Supabase durante este corte.

## Estado por frente

| Frente | Implementación/validación | Integración | Despliegue | Bloqueo |
|---|---|---|---|---|
| PERSIST-07.3B.1 | PASS read-only | Rama candidata | No aplica | Cerrado |
| PERSIST-07.3B.2 Delta | PASS offline en Actions; módulo aislado | Rama candidata | Sin despliegue | Certificación conectada y entrega del otro programador |
| PERSIST-07.3B.3 réplica pedidos | Contrato puro y tests añadidos | Pendiente CI | No desplegado | CI y revisión funcional de retención/frescura |
| Auth y permisos | Auth/profile presentes; P07/P06 desechable PASS | Código candidato | Sin aceptación frontend real | Login, sesión, revocación y permisos reales |
| Compras/recepción | Estructura T1 existente; contratos T2 parciales | Pendiente | Sin operación T2 | Fuente elegible y relación compra/lote/recepción |
| Reparto T2 | Proyección P06/P07 | Pendiente | Sin operación T2 | Fuente de rutas/paradas/destinatarios |
| Netlify | Reporte externo indica Fase 2 publicada | SHA/deploy por verificar | Deploy reportado, no verificado aquí | URL, ID, SHA y smoke test |
| GO operativo | No aprobado | No integrado a development | No activado | Aceptación integral y autorización de corte |

## Guardias

No habilitar PRODUCTIVE por sustitución masiva de literales QA. No reactivar duties/grants históricos. No derivar stock de compras, pedidos o ausencia de filas. No convertir rutas T1 en reparto T2. No activar gates hasta que las pruebas reales, la matriz de permisos, las fuentes y la reversión estén aprobadas.

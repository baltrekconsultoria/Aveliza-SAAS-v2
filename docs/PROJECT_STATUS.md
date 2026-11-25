# Estado del proyecto Aveliza

**Corte de evidencia. 24/11/2026.** El estado corresponde al alcance indicado en cada fila. Consulta el [roadmap](ROADMAP.md) para dependencias y el [índice de continuidad](HANDOFF.md) para retomar un frente.

**Referencia de integración.** GitHub identifica `development` como rama predeterminada. El HEAD consultado es [`b1b6f0d`](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/commit/b1b6f0d17bb1d6ee6efe7e0b78b6a81a45311926). GitHub muestra el [PR #31](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/31) integrado y el [PR #30](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/30) en borrador.

| Frente | Implementación y validación acreditadas | Integración | Despliegue | Aprobación funcional |
| --- | --- | --- | --- | --- |
| F1 · Compras y T1 | Modularización concluida según el contexto histórico. La release del 24/09 es la base utilizada por F2. El estado anterior registra QA local de Pedidos/Rutas con alcances distintos. | La rama `development` contiene evolución de T1, incluido el reporte de kilometraje de solo lectura del [PR #26](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/26). | Versión y esquema actuales por confirmar con el equipo. | Hay aceptaciones parciales históricas. Cierre integral de F1 por confirmar con el equipo. |
| [F2 · Almacén, HMI y despacho](handoff/F2_WAREHOUSE_DISPATCH.md) | Baselines y vistas de QA versionadas en ramas F2. B3-A/B3-B tienen evidencia local con MOCK y un guion de aceptación preparado. | Checkpoint B3B en `bb097df` en local. Hay trabajos separados en GitHub. | Paquetes QA locales. Versión instalada y perímetro de Hostinger QA por confirmar. | Existen acuerdos parciales. Aceptación del flujo operativo por escenarios pendiente. |
| [F2 · SharePoint](handoff/F2_SHAREPOINT.md) | Candidato SP-06 protegido. La auditoría de referencia, navegador y las variantes simuladas tienen resultados locales. | R7 en `e070168` como integración local de referencia. SP-11B sin integrar. SP-11E en propuesta privada. | Evidencia histórica del lector v6. Correspondencia operativa con la identidad de aplicación y permiso efectivo pendientes. | El diagnóstico delegado tiene alcance técnico limitado. SP-12 en **NO-GO**. |
| [F2 · Permisos y RLS](handoff/F2_PERMISSIONS_RLS.md) | DB-02-M documenta base privada en Supabase compartido. DB-02-N registra QA restringida con JWT y un intento separado de concurrencia HTTP que terminó en 400. Se versionó un ajuste con validación en vivo pendiente. | [PR #30](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/30) abierto en borrador. `development` conserva migraciones históricas de lectura QA. | Evidencia histórica de cambios privados autorizados en el entorno compartido y de la función v1. El ajuste posterior figura pendiente de redespliegue en la fuente revisada. | Diseño P06 ratificado por TI. La habilitación operativa y el cierre de las pruebas de concurrencia siguen pendientes. |
| [F2 · Balanzas](handoff/F2_SCALES.md) | HW01 de lectura y HW02/HW03 de piloto documentados. HW05B ensayado con TCP simulado, con sincronización de código y CI pendiente según su nota de versionado. | Paquetes e integración QA en rama local. HW01–HW05 publicados en ramas de trabajo con alcances diferentes. | El documento de HW05B reporta HW03 en el equipo del cliente a ese corte. Instalación actual y operación con hardware real por confirmar con TI. | Confirmar captura supervisada, criterios de estabilidad y aceptación del operador. |
| Hostinger y releases | Preflight y empaquetado con PostHog incluidos en el PR #31. [Guía del release](HOSTINGER_POSTHOG_RELEASE_RUNBOOK_20261123.md). | PR #31 integrado en `development`. | Confirmar por entorno la versión publicada y las verificaciones posteriores. | Aceptación de F2 y autorización de despliegue por entorno pendientes de evidencia. |

## Pendientes históricos de F1

- El corte de septiembre marcó la aplicación en Cloud de migraciones de corrección, cancelación y anulación de Rutas como pendiente de verificación. Conciliar con el entorno autorizado antes de reutilizar ese estado.
- Sigue sin decisión acreditada en este inventario la restricción a la reasignación de Chofer o recursos con la Ruta en operación física.
- Confirmar con el equipo el estado de los datos maestros, QA de Chofer, configuración de Power BI y deuda de pruebas antes de cerrar F1 en el planning.

Consulta el [corte original del 24/09/2026](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/b1b6f0d17bb1d6ee6efe7e0b78b6a81a45311926/docs/PROJECT_STATUS.md) para el detalle histórico.

## Actualización de integración F2 / T2 (25/11/2026)

La rama candidata T2 conserva el avance de PERSIST-07 y el historial de trabajo QA siguiente. Consultar [roadmap de salida productiva](f2/PERSIST07_SALIDA_PRODUCTIVA_T2.md) para el estado actualizado y las verificaciones pendientes. No equivale a despliegue ni aprobación funcional; la rama development no se modifica.

### Historial de la rama F2 previo a la reconciliación

## Piloto QA de lectura SharePoint (2026-11-19)

Entrada independiente con fixtures y correcciones efímeras. La lectura real queda pendiente de autorización, configuración y validación del entorno QA. Consulte [contrato y condiciones del piloto](WAREHOUSE_T2_SHAREPOINT_QA_READ.md).

## Tablero de despacho F2 · QA local (2026-11-20)

- Seleccionar una zona en el tablero filtra los pedidos pendientes y actualiza el contador. El filtro se puede quitar con «Ver todos» o con el botón «Filtrar» de la zona activa.
- La etapa A del tablero MOCK conserva la asignación directa de pedidos que caben, agrega «Asignar parte» y permite confirmar de forma explícita una sobrecarga calculada. El [inventario T1 y propuesta F2](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md) registra el alcance y las decisiones pendientes.
- F2 B1 incorpora una proyección pura de demanda con correspondencias explícitas por versión de origen y cobertura MOCK. Los saldos operativos y la conexión al tablero se mantienen pendientes. [Contrato B1](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md#b1--proyección-de-demanda-qa)
- F2 B2 incorpora un ledger puro MOCK para pendiente y disponibilidad compartida, con confirmación atómica, versiones por saldo, idempotencia y reversión. [Contrato B2](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md#b2--ledger-mock-de-disponibilidad-compartida)
- F2 B3-A incorpora un editor experimental de reservas B1+B2 en una compilación standalone optativa. La etapa A conserva su editor y sus datos. [Alcance B3-A](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md#b3-a--editor-experimental-mock)
- El ZIP estático Hostinger QA B3-B del 20/11/2026 fue verificado con datos MOCK en raíz y subcarpeta. La revisión técnica manual fue favorable según el operador. La aprobación del funcional y la publicación siguen pendientes. [Guion de revisión](WAREHOUSE_T2_F2_B3B_E2E_MOCK.md)
- Quedan por acreditar el permiso operativo de salida, la corrección entre autorización y partida, la evidencia de recepción y la elegibilidad del temporal. [Máquina de estados MOCK](WAREHOUSE_T2_F2_B3B_DISPATCH_CYCLE_MOCK.md)

# Roadmap de Aveliza

**Actualización F2, 07/12/2026:** aplicar el [roadmap consolidado GOV-SIMPLIFY-04](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/bce764157aa2c7373e4159a0162028177d3d20d5/docs/ROADMAP.md). Vercel sustituye a Netlify como destino F2 actual; Netlify queda en pausa. El contenido siguiente conserva el planning histórico de esta rama; contrastar pendientes con el [estado F2](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/bce764157aa2c7373e4159a0162028177d3d20d5/docs/PROJECT_STATUS.md) y [matriz de vigencia](GOV_RESTRICTIONS_REVIEW_20261207.md).

**Corte de evidencia. 24/11/2026.** La secuencia sigue dependencias verificables. Consulta [estado](PROJECT_STATUS.md) para el avance por entorno, [decisiones](FUNCTIONAL_DECISIONS.md) para las reglas abiertas y [continuidad](HANDOFF.md) para el siguiente paso de cada frente.

## Fase 1 · Base operativa de Compras y T1

| Hito | Estado al corte | Dependencia y criterio de cierre |
| --- | --- | --- |
| Modularización de la aplicación | Completada según [AI_CONTEXT](../AI_CONTEXT.md), con build y TypeScript conformes en el corte histórico. | Hito técnico histórico cerrado en su propio alcance. |
| Línea operativa Compras → T1 → Chofer | Entrega base identificada por [`release/aveliza-2026-09-24`](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/tree/28bb927). Evolución de T1 integrada después en `development`. | **Equipo:** conciliar versión, migraciones y QA en el entorno que corresponde. **Funcional:** confirmar cobertura pendiente de Chofer y cierre general de la fase. |
| Discrepancias históricas | Los pendientes de Rutas y datos maestros quedaron registrados en el corte de septiembre. | **Equipo:** verificar el estado de correcciones y migraciones. **Funcional:** resolver la política de reasignación de recursos durante la ruta. |

## Fase 2 · Almacén T2, pesadas y despacho

| Frente | Estado al corte | Dependencia y criterio de cierre |
| --- | --- | --- |
| Almacén T2 · Compras y recepción | Lectura de contexto T1, recepción y correcciones de QA en ramas y paquetes. Hay escenarios preparados para acreditar entrada y disponibilidad. | **Funcional:** validar fuente autorizada, catálogo de envases y tara, reglas de corrección y consistencia entre recepción acreditada, saldo y balance. **Equipo:** acreditar que el caso pasa con el contrato de persistencia aprobado. |
| Almacén T2 · HMI, stock y despacho | B3-A/B3-B en checkpoint local con MOCK. El guion cubre asignación completa y parcial, competencia por saldo, salida, sobrecarga y devolución. | **Funcional:** aceptar escenarios, datos maestros y reglas pendientes de [despacho](FUNCTIONAL_DECISIONS.md#pendientes-de-confirmación). **Equipo:** integrar el modelo transaccional aprobado y conservar trazabilidad al sustituir fixtures por fuentes autorizadas. |
| SharePoint · Venta y fuentes | ADR 0008 en propuesta en rama dedicada. Piloto QA acotado por SP-06 y diagnóstico de SP-11. [Checkpoint de SharePoint](handoff/F2_SHAREPOINT.md). | La prueba delegada A/B/D solo informa el diagnóstico. **TI/M365 y Data:** acreditar runtime, identidad y grant efectivo de dos listas QA. Para SP-12, completar las precondiciones y obtener GO explícito. **Funcional/Data:** validar el contrato y la fuente comercial antes de una integración operativa. |
| Permisos y RLS · DB-02 | Diseño P06 ratificado por TI. Evidencia histórica en QA privada de Supabase compartido. PR #30 en borrador, corrección de 400 de DB-02-N pendiente de validación en vivo. | **TI:** aprobar el entorno y la intervención que correspondan. Completar verificación de JWT, revocación, aislamiento y concurrencia real con auditoría y conciliación. **Funcional:** validar P01/P02 en los casos operativos. Criterios en [QA](qa/README.md). |
| Balanzas · HW01–HW05 | Lectura local y captura supervisada documentadas en ramas de QA. HW05B probado con simuladores. | **TI y operador:** conciliar qué versión está instalada, validar equipo de laboratorio Windows, exclusividad, estabilidad, recuperación y reversión. Definir GO de piloto antes de sustituir HW03 o capturar una pesada real. |
| Validación funcional integral | [Guion saneado de criterios](qa/README.md) y paquetes locales. Hay confirmaciones parciales de reglas. | **Funcional:** ejecutar escenarios, documentar resultado por caso y aprobar alcance. **Equipo:** resolver regresiones y repetir escenarios afectados por cambios de permisos, fuentes o hardware. |
| Release y despliegues | La integración de PostHog y su runbook están en `development`. Existen paquetes QA de F2 y antecedentes de QA privada con perímetros distintos. | **Equipo/TI:** verificar qué se publicó en cada entorno. Para una nueva release, fijar SHA, artefacto, preflight, respaldo privado y reversión. Obtener autorización específica y registrar comprobación posterior conforme al [runbook](DEPLOYMENT.md). |

### Orden por dependencias

1. Preparar y aceptar los escenarios sintéticos de Almacén/HMI/despacho. En paralelo, cerrar la evidencia que falta en SharePoint, DB-02 y balanzas.
2. Para cualquier prueba conectada, confirmar entorno y alcance por componente. Aplicar los gates de SharePoint, permisos transaccionales o hardware según la intervención aprobada.
3. Integrar el candidato de release tras la validación técnica y funcional correspondiente. Publicar por entorno con autorización y comprobación posterior.

**Equipo:** confirmar secuencia final y responsables por frente. Los cortes históricos documentan evidencia, y los cambios de calendario requieren una decisión del equipo.

# Handoff · F2 Almacén y despacho

| Campo | Referencia |
| --- | --- |
| Última actualización | 24/11/2026. |
| Responsable | Funcional de Almacén y Despacho para aceptación de escenarios. Responsable técnico pendiente de identificación. |
| Rama y SHA | `checkpoint/aveliza-f2-b3b-qa-20261120` en `bb097df` (checkpoint local); [`feat/phase2-t2-dnd-qa` en `ee46ca5`](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/tree/ee46ca5) (referencia versionada de QA). |
| Entorno | QA local con MOCK. Existen paquetes QA; versión instalada y perímetro de Hostinger QA pendientes de comprobación por el equipo. |
| Último hito validado | Evidencia local de B3-A/B3-B con MOCK. El guion del 23/11 prepara escenarios de recepción, HMI y despacho para aceptación. |
| Bloqueos | Aceptación del flujo operativo, datos maestros y reglas de [despacho](../FUNCTIONAL_DECISIONS.md#pendientes-de-confirmación). Sustitución de fixtures sujeta a aprobación del contrato transaccional y de las fuentes. |
| Siguiente acción | El funcional debe revisar y aceptar por escenario el guion sintético, y el equipo debe registrar la evidencia según los [criterios QA](../qa/README.md). Fecha de ejecución y responsable técnico pendientes de actualización. |
| Autorizaciones y restricciones | Los acuerdos funcionales parciales tienen el alcance de sus fuentes. Autorización de pruebas conectadas, escrituras operativas o despliegue pendiente de acreditar por su responsable. |

## Continuidad INT-F03.5C.5 — 27/11/2026

Trabajo local en `feat/f2-int-f03-5-local-20261126`, base `0768b99d9d4ea4cd65615cc5f80f0c9b4a904d8b`; candidata y pruebas en el worktree, sin integración ni despliegue. Detalle, evidencia saneada, límites y próxima revisión en [lectura T1 por ruta](../f2/INT_F03_5C5_RUTAS_T1.md). Responsable de validación y aceptación: por confirmar. El resultado conectado C.4B es puntual y el conteo Network exacto está pendiente. Data debe definir contrato mínimo y autorización del servidor antes de entrega conectada; funcional debe revisar presentación y semántica. Sin autorización de nuevas lecturas remotas, cambios alojados, despliegue, P07 ni persistencia. SP-12 NO-GO.

## Continuidad INT-F03.5C.5A — 27/11/2026

Certificación offline de extremo a extremo y capturas sintéticas en [lectura T1 por ruta](../f2/INT_F03_5C5_RUTAS_T1.md#int-f035c5a--certificación-offline-de-extremo-a-extremo). Se corrigieron controles de navegación e invalidación por evento duplicado de sesión. El recorrido interceptado no certifica autorización ni minimización de servidor; aprobación funcional y publicación siguen pendientes. NET-07 permanece sintético y SP-12 NO-GO. Responsable de aceptación: por confirmar.

## Continuidad INT-F03.5C.6 — 27/11/2026

Candidata estática sintética NET-08-QA preparada localmente para aceptación funcional, sin publicación ni cambios en NET-07. Consulta por rutas y contexto visual compartido documentados en [lectura T1 por ruta](../f2/INT_F03_5C5_RUTAS_T1.md#int-f035c6--candidata-estática-net-08-qa). Verificar `build-info.json` y SHA256 del paquete antes de cualquier publicación manual. La aceptación funcional, contrato mínimo y autorización de servidor siguen pendientes; SP-12 NO-GO.

## Continuidad INT-F03.7 — 27/11/2026

El operador reporta NET-08-QA publicado y verificado, deploy y artefactos de reversión en [checkpoint NET-09-RO](../f2/INT_F03_7_NET09_RO.md). Puerto mínimo de dos lecturas, propuesta SQL y casos preparados solo localmente para Data; no hay funciones instaladas ni transporte conectado al contrato nuevo. Entrada aislada previa conserva RPC amplias y no está lista para publicación protegida. Data y Alexis deben aprobar permisos, campos, límites, semántica y entorno antes de instalación y certificación. Sin despliegue nuevo; SP-12 NO-GO.

## Continuidad INT-F03.7A.1 — 27/11/2026

Contrato ajustado según hallazgos administrativos reportados; prototipo y pruebas de PostgreSQL 18.6 ejecutados solo en clúster inventado efímero y eliminado, con resultados y límites en [contrato](../f2/propuestas-int-f03-7/CONTRATO.md#resultado-técnico-local-int-f037a1). La autorización por usuario y recurso es sintética; Data debe definir el predicado real y revisar accesos directos, campos de unidad, densidad y significado del cero. Sin migración instalable ni transporte productivo. NET-08-QA conservado; SP-12 NO-GO.

## Continuidad INT-F03.7A.2 — 27/11/2026

Transporte RPC provisional solo por cliente inyectado, desactivado y sin enlace productivo; tres suites QA pendientes y TypeScript pasaron. Detalle, comandos y supuestos de firmas en [checkpoint NET-09-RO](../f2/INT_F03_7_NET09_RO.md#int-f037a2--transporte-provisional-y-deuda-qa). Data debe aprobar contrato, autorización y campos antes de instalar o conectar. NET-08-QA intacto; SP-12 NO-GO.

## Continuidad NET-09-RO F0–F3 — 27/11/2026

Candidata SQL local por concesión explícita de perfil/ruta/compra, sin instalación ni usuarios reales; instalación y reversión aprobadas en PostgreSQL 18 desechable con rol postgres NOSUPERUSER simulado. La compatibilidad 17, privilegios del catálogo alojado, regresión T1 completa y vías alternativas siguen pendientes. Siguiente F3/F4 y resultados en [checkpoint central](../f2/INT_F03_7_NET09_RO.md#net-09-ro--f0-f1-f2-y-avance-f3). NET-08-QA conservado; SP-12 NO-GO.

# QA de Aveliza

Este índice reúne criterios y permite ubicar evidencia saneada. El avance por componente y entorno se registra en [estado](../PROJECT_STATUS.md). Los límites de la próxima prueba SharePoint están en [su handoff](../handoff/F2_SHAREPOINT.md).

| Frente | Escenarios y criterio de aceptación | Evidencia de partida |
| --- | --- | --- |
| Almacén T2 · Recepción/HMI | Verificar el flujo táctil y de pesada sintética. Acreditar recepción, correcciones y actualización consistente del saldo. Registrar disponibilidad, unidad y caso aplicado. | Guion local del 23/11, con aceptación por escenario pendiente. |
| Almacén T2 · B3B | Excluir Pre-venta de la asignación. Demostrar reserva completa, competencia por saldo, parcial con remanente, sobrecarga con autorización, salida y devolución acreditada. Conciliar físico, reservado, disponible y pendiente comercial conforme a la regla aprobada. | Checkpoint local `bb097df`, con transporte y persistencia según el escenario MOCK. |
| SharePoint | Registrar el resultado clasificado de A/B/D cuando se ejecute la intervención delegada. Para SP-12 acreditar identidad y alcance de aplicación, lectura limitada y proyección esperada antes del GO. | Matriz simulada local SP-11F y [checkpoint](../handoff/F2_SHAREPOINT.md). |
| Permisos/RLS | Probar actor vigente y rechazo al actor ajeno, vigencia de permisos por carga, herencia, ambas formas de revocación, auditoría, E2E con JWT y concurrencia transaccional con reconciliación y replay. | [Gates DB-02-D](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/8fe34d7/docs/db02d/DB02D_RELEASE_GATES.md) y [PR #30](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/30). Las pruebas deben indicar si se ejecutaron de forma aislada o en QA privada de base compartida. |
| Balanzas | Acreditar en laboratorio estabilidad y frescura, fallos de red, captura supervisada, instalación Windows, exclusividad, recuperación y reversión. Para hardware real, registrar autorización y resultado por equipo. | [HW05B](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/646041e/docs/WAREHOUSE_T2_HW05B_STATE_AND_RECOVERY_QA.md), con evidencia simulada. |
| Release | Vincular el artefacto con el SHA. Confirmar preflight, respaldo verificable, carga autorizada, smoke test y estado de reversión en el entorno correspondiente. | [Runbook Hostinger](../HOSTINGER_POSTHOG_RELEASE_RUNBOOK_20261123.md). |

Para cada evidencia, registra hito, fecha, commit o versión, entorno, tipo de datos, resultado, casos omitidos y limitaciones. Usa datos sintéticos y resúmenes. Las trazas completas, capturas operativas y archivos de restauración quedan bajo custodia privada.

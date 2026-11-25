# Handoff · F2 Permisos y RLS

| Campo | Referencia |
| --- | --- |
| Última actualización | 24/11/2026. |
| Responsable | TI para seguridad, entorno y autorización de intervenciones. Funcional para validar los casos operativos P01/P02. Responsable técnico nominal pendiente de identificación. |
| Rama y SHA | [`feat/phase2-t2-db02l-operational-permissions-rls-design` en `abb4789`](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/tree/abb4789). [PR #30](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/30), en borrador según el corte. |
| Entorno | QA privada aislada lógicamente dentro de Supabase compartido. La evidencia histórica identifica la función v1. |
| Último hito validado | Diseño P06 ratificado por TI y QA restringida con JWT documentada. El intento posterior de concurrencia HTTP terminó en 400 y se documentó un ajuste pendiente de redespliegue y prueba en vivo. |
| Bloqueos | Concurrencia transaccional real pendiente de acreditar. Quedan por validar alcance y revocación, y los casos funcionales P01/P02. |
| Siguiente acción | Obtener decisión de TI sobre la intervención en el entorno QA compartido. Si se autoriza, conciliar el caso de prueba antes de la validación del ajuste y registrar JWT, concurrencia, replay, revocación y auditoría según los [gates de QA](../qa/README.md#qa-de-aveliza). |
| Autorizaciones y restricciones | La ratificación de P06 cubre el diseño. Los cambios privados históricos tuvieron su propio alcance. El redespliegue, la repetición de la prueba y la habilitación operativa requieren autorización explícita y vigente. |

El HTTP 400 de este frente corresponde a DB-02-N. El incidente Graph 400 de SharePoint se sigue en [su handoff](F2_SHAREPOINT.md).

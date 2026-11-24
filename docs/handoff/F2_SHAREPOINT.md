# Handoff · F2 SharePoint

| Campo | Referencia |
| --- | --- |
| Última actualización | 24/11/2026. |
| Responsable | Responsable operativo único pendiente de identificación. TI/M365 y Data deben acreditar identidad y alcance efectivo según el [roadmap](../ROADMAP.md). |
| Rama y SHA | `integration/phase2-r7-sharepoint-qa` en `e070168` (integración local de referencia). Base documental `development` en [`b1b6f0d`](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/commit/b1b6f0d17bb1d6ee6efe7e0b78b6a81a45311926). SP-06 se identifica por su manifiesto privado. |
| Entorno | Validaciones en local con datos o transporte simulados. Diagnóstico delegado previsto solo en QA sintética. Correlación del runtime v6 con la identidad de aplicación pendiente. |
| Último hito validado | SP-11F, variantes A/B/C/D con transporte simulado. |
| Bloqueos | Grant efectivo, identidad del runtime y Graph 400 histórico. `remote_scope_verification_pending` vigente y SP-12 en **NO-GO**. |
| Siguiente acción | [GET delegadas A, B y D](#siguiente-acción-aprobada), sujetas a verificación de alcance y vigencia. |
| Autorizaciones y restricciones | Autorización del usuario para las tres GET delegadas sobre QA-H01. Conservar SP-06 protegido, SP-11B sin integrar y SP-11E como propuesta privada. Revalidar vigencia y alcance antes de ejecutar. La prueba conectada SP-12 requiere un GO explícito. |

## Checkpoint SharePoint

| Punto | Estado al corte |
| --- | --- |
| SP-06 | Candidato protegido. La estrategia de versionado de su delta requiere decisión de seguridad sobre la historia. |
| SP-11B | Parche `invalidFields` validado localmente, sin integrar. |
| SP-11C | Consentimiento Entra acreditado. Pendientes el grant efectivo SharePoint y la identidad usada por el runtime. |
| SP-11D | Auditoría de referencia y navegador conformes en local. La seguridad del runtime desplegado sigue pendiente de acreditación. |
| SP-11E | Fuente v6 cotejada. Parche Graph privado propuesto. |
| SP-11F | Variantes A, B, C y D conformes con transporte simulado. |
| GET delegado QA-H01 | A, B y D autorizadas por el usuario y pendientes de ejecución al corte. |
| Graph 400 histórico | Abierto. |
| `remote_scope_verification_pending` | Vigente. |
| SP-12 | **NO-GO**. |

## Siguiente acción aprobada

En una intervención posterior dedicada al diagnóstico, ejecutar únicamente **GET delegadas A, B y D** sobre **QA-H01**, con el protocolo privado de SP-11F y el alcance autorizado por el usuario al corte. Verificar antes de empezar que la sesión delegada y el destino sintético corresponden al perímetro aprobado. El protocolo privado es un requisito de ejecución. Si el agente carece de acceso, debe obtenerlo del responsable autorizado antes de efectuar solicitudes.

Registrar para GitHub solo la variante, el estado HTTP, la clasificación saneada del resultado y la conclusión dentro del alcance delegado. Conservar la traza íntegra en custodia privada. Parar si la identidad, el destino o el perímetro no coinciden, si aparece contenido comercial o si se necesita ampliar la prueba. C queda como variante de referencia simulada.

Para reconsiderar **SP-12**, acreditar la versión y la identidad efectiva del runtime, el grant de solo lectura limitado a las dos listas QA y las demás precondiciones de seguridad del piloto. Hace falta un GO explícito para la prueba conectada. El origen del Graph 400 histórico requiere evidencia de la solicitud original y su correspondencia con el comportamiento bajo la identidad de aplicación acreditada.

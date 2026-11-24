# Instrucciones para agentes de Aveliza

GitHub es la referencia del equipo para contexto, planificación, decisiones y continuidad. La rama de integración es `development`. Las autorizaciones operativas las da el responsable de la intervención, con alcance y entorno explícitos.

## Al retomar el proyecto

1. Identifica el frente de trabajo. Consulta el [roadmap](docs/ROADMAP.md), el [estado global](docs/PROJECT_STATUS.md) y el handoff específico en el [índice de continuidad](docs/HANDOFF.md). Revisa las [reglas de desarrollo](DEVELOPMENT_RULES.md) y, si aplica, las [reglas de negocio](docs/BUSINESS_RULES.md), las [decisiones funcionales](docs/FUNCTIONAL_DECISIONS.md) y los [ADR](docs/adr/README.md).
2. Comprueba rama, SHA, worktree y cambios locales. Contrasta la referencia con GitHub antes de afirmar que un cambio está integrado. Respeta los worktrees y candidatos protegidos y conserva las modificaciones concurrentes de otros desarrolladores.
3. Antes de cada operación remota, revalida la vigencia de la autorización y su alcance, incluidos acción, identidad, destino y entorno. Revisa dependencias y criterios de parada. Si cambia el perímetro o la autorización ya no está vigente, obtén y registra una autorización aplicable antes de actuar.
4. Actualiza únicamente los documentos afectados por tu trabajo. Si cambió un checkpoint, actualiza el handoff de ese frente. Mantén los secretos, datos comerciales, salidas remotas, identificadores sensibles y respaldos en el canal privado autorizado. Versiona resultados saneados y criterios reproducibles con datos sintéticos.

## Estado y evidencia

Registra cada dimensión por separado y solo con su evidencia. Usa «por confirmar» si falta evidencia y «no aplica» si la dimensión queda fuera del hito. Documenta SHA o versión, entorno, alcance de prueba y fecha de evidencia cuando estén disponibles.

| Estado | Evidencia mínima |
| --- | --- |
| Implementado | Cambio identificado en un commit o en un candidato local protegido y referenciado. |
| Validado localmente | Caso, entorno local, tipo de datos o transporte, resultado y limitaciones. |
| Integrado | Rama destino y SHA que contiene el cambio. Identifica si la integración es local o en `development` de GitHub. |
| Desplegado | Entorno, versión o artefacto instalado y verificación posterior. Identifica el componente y el perímetro exactos. |
| Aprobado funcionalmente | Rol que decide, fecha, regla o caso aceptado y alcance. Registra por separado la aprobación de diseño técnico y la autorización de ejecución. |

## Mantenimiento documental

| Momento | Actualización mínima |
| --- | --- |
| Cierre de jornada | Registra en el handoff del frente el SHA, pruebas, bloqueos, siguiente acción y alcance vigente. Actualiza el estado global si cambió. Identifica cuándo el avance se limita a una copia local. |
| Cierre de hito | Contrasta los criterios del roadmap con las evidencias. Registra el resultado en estado y, si aplica, la evidencia saneada en [QA](docs/qa/README.md). Actualiza las dependencias y el handoff afectados. |
| Antes de migrar de chat o agente | Revalida rama, SHA y cambios locales. Deja en el handoff del frente un punto de partida reproducible, la acción aprobada, el entorno, las condiciones de parada y las dependencias. Si falta aprobación, indica la decisión a obtener. |
| Después de una decisión funcional | Registra la regla y su alcance en decisiones o en la especificación de dominio. Identifica el acuerdo al que sustituye y actualiza los casos de aceptación que afecta. |
| Después de un despliegue autorizado | Registra en estado y QA el entorno, componente, SHA o versión, verificación posterior, resultado y estado de reversión. Actualiza el handoff correspondiente si cambian los bloqueos o el próximo paso. |

Cada handoff registra fecha de última actualización, responsable o rol acreditado, rama y SHA, entorno, último hito validado, bloqueos, siguiente acción, autorizaciones y restricciones. Si falta evidencia de algún campo, marca la actualización como pendiente de su responsable.

Cada afirmación tiene un documento principal. Enlázalo desde los demás. Mantén trazabilidad al historial de Git para cortes anteriores.

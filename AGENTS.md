# Instrucciones para agentes de Aveliza

## 1. Principios

- Priorizar entregas funcionales, calidad, simplicidad y continuidad operativa.
- Resolver problemas de forma autónoma dentro del alcance autorizado; reutilizar componentes y contratos existentes.
- Aplicar controles proporcionales al riesgo, proteger la información y evitar validaciones o aprobaciones redundantes.

## 2. Contexto y continuidad

GitHub es la referencia compartida. La rama de integración es `development`. Identificar objetivo, rama, SHA y estado del trabajo; preservar cambios concurrentes y candidatos protegidos. Consultar solo las referencias pertinentes:

- [Roadmap](docs/ROADMAP.md), [estado](docs/PROJECT_STATUS.md) y [handoff](docs/HANDOFF.md).
- [Reglas de desarrollo](DEVELOPMENT_RULES.md), [reglas de negocio](docs/BUSINESS_RULES.md), [decisiones funcionales](docs/FUNCTIONAL_DECISIONS.md) y [ADR](docs/adr/README.md), según el cambio.

Para interpretar bloqueos de etapas anteriores, consultar la [matriz de vigencia GOV-SIMPLIFY-03](docs/GOV_RESTRICTIONS_REVIEW_20261207.md) cuando resulte pertinente; no es una autorización de ejecución.

Contrastar documentación, código e infraestructura efectiva cuando exista una discrepancia. Los checkpoints históricos conservan evidencia, no constituyen automáticamente restricciones vigentes. Verificar las decisiones posteriores; una restricción específica vigente o una autorización vencida no se elimina por esta política.

## 3. Autonomía y autorizaciones

**Nivel 1 — Desarrollo autónomo.** Dentro de una tarea autorizada: analizar, implementar, corregir, probar localmente con datos sintéticos, preparar migraciones, consultar metadatos técnicos autorizados, documentar y realizar commits, push y CI en ramas de trabajo sin efectos productivos. No solicitar confirmaciones por cada paso ordinario. Verificar destino y efectos de los triggers antes de publicar cambios; no asumir que una rama es inocua.

**Nivel 2 — Operaciones controladas.** Lecturas comerciales, pruebas conectadas, renovación de permisos específicos, despliegues de evaluación y persistencia aislada requieren autorización del responsable con acciones, identidad o rol, destino, entorno, datos y vigencia definidos según corresponda. Una autorización vigente cubre todos los pasos comprendidos en ella; no pedirla de nuevo si se mantienen sus condiciones. Una publicación en un destino productivo, incluso de evaluación, se rige por Nivel 3.

**Nivel 3 — Operación productiva.** Migraciones productivas, escrituras reales, activación de canales, cambios de seguridad globales, operaciones destructivas y despliegues productivos requieren autorización expresa para el alcance correspondiente y verificación de impacto, recuperación y resultado proporcional al riesgo. No extender una autorización de lectura a escritura ni una de evaluación a producción. No omitir controles técnicos o aprobaciones obligatorias de la plataforma.

Si cambia el alcance, caduca la autorización o aparece un riesgo material no cubierto, detener solo la operación afectada y solicitar la decisión necesaria. La aprobación funcional y la autorización técnica de ejecución son distintas.

## 4. Gestión de bloqueos

Identificar causa concreta, evidencia, impacto y alternativa viable. Distinguir restricciones técnicas, funcionales, operativas y de seguridad. Continuar con las actividades independientes; solicitar intervención humana solo cuando sea indispensable. No convertir mejoras recomendadas o pruebas ajenas al alcance en bloqueos generales. No añadir aprobaciones sin justificación concreta ni declarar validada una operación cuya prueba necesaria falta.

## 5. Seguridad e integridad

Proteger secretos y datos sensibles; respetar permisos, RLS y ámbitos de acceso; separar datos sintéticos, evaluación y producción; validar operaciones críticas en backend; prevenir duplicidades, inconsistencias y pérdida de información. No publicar secretos ni datos comerciales en GitHub, ampliar accesos fuera del alcance autorizado o debilitar controles para solucionar errores. Mantener las restricciones específicas vigentes de cada frente.

## 6. Calidad y entrega

Probar según el impacto del cambio y reutilizar evidencias solo si siguen siendo aplicables al componente y sus dependencias. Distinguir implementado, validado, integrado, desplegado y aprobado funcionalmente; no afirmar resultados no comprobados.

Al cerrar un hito relevante o transferir el trabajo, registrar en el handoff afectado: cambios, rama/SHA, entorno, pruebas, resultado, límites, siguiente acción y autorizaciones vigentes cuando correspondan. Actualizar estado, decisiones o QA solo si cambian; enlazar la referencia canónica en lugar de duplicarla. Mantener evidencia saneada y reproducible y usar el historial de Git para trazabilidad.

El objetivo es entregar funcionalidades completas, mantenibles y verificables con la menor carga administrativa necesaria.

# F2-LIVE.39 — revisión de jornada de evaluación

Fecha: 07/12/2026, hora de Perú. Rama `integration/f2-net09-persist07-candidate-20261130`. Base: `7e477782c389b7d2dbc0b9aefed08e682bb4e68c`, CI `47849947205` aprobado. Publicación preoperativa comunicada: `cb769917ebe6443e85a64dac6bd9b8be50d8478d`, deployment `dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs`. Este incremento no está publicado; su CI corresponde al SHA que contenga estos cambios.

## Implementación y límites

La proyección compartida de `evaluationWeighingProgress.ts` se usa en Grilla/Gestión, Asignación y Pesadas para comparar jabas programadas, lecturas simuladas y pendientes por asignación, pedido, tráiler ingresado y jornada. Detecta captura sin asignación, referencia contradictoria, cantidad inválida, duplicidad y exceso/incidencia. Conserva el valor observado cuando está informado; ante inconsistencia deja el pendiente sin determinar. Una ausencia de capturas en la colección completa de la sesión significa ninguna pesada simulada, no stock ni disponibilidad física.

La revisión plegable en Gestión muestra jornada, pedidos, tráileres, incidencias, número de movimientos y capturas; el detalle de una asignación enlaza su referencia con movimientos, motivos y capturas. El historial previo conserva antes/después; los tickets mantienen sus referencias originales. Es revisión de evaluación, no cierre operativo ni conciliación física. El HMI recibe la misma proyección en lugar de volver a calcularla por tarjeta. Las restricciones para modificar asignaciones pesadas permanecen.

En la demo separada, el HMI reutiliza la proyección para sus comparaciones y señala revisión cuando una lectura original fue anulada; esa anulación no libera saldo ni modifica la pesada original. Las solicitudes y devoluciones pesadas sintéticas siguen separadas. No se incorporó un comando de corrección productiva: falta definir y acreditar la corrección vinculada, efectos físicos, reconciliación y autorización server-side. La demo y sus permisos simulados no se importan al perfil conectado.

## Matriz funcional compacta

| Categoría | Estado y límites |
|---|---|
| Conectado acreditado | Autenticación y lector P07 existente bajo sus permisos; candidatos por fecha y detalle por ID. La selectividad antes del detalle y la cobertura completa no están acreditadas. Las rutas NET-09 requieren concesiones vigentes; compras consolidada de 01/12 y stock selectivo no están disponibles. La evidencia real anterior no valida este incremento. |
| Evaluación en memoria | Asignaciones parciales, M/H de evaluación separado de las cantidades comerciales, historial con motivo, traslados, pesadas y tickets simulados, revisión por pedido/tráiler/jornada e incidencias. Se limpia al perder identidad o autorización. No acredita existencia, saldo, autorización operativa ni persistencia. |
| Solo demo sintética | Compras/ajustes de ejemplo, distribución versionada, conciliación acotada, presencia, cross-docking, solicitud y devolución pesada, anulación y controles simulados. No acredita movimientos físicos, autorizaciones ni saldos reales. |
| Pendiente Data/TI | Lectura P07 selectiva antes del detalle con alcance verificable; concesiones y acceso efectivos; compras y vínculos T1, stock con alcance acreditado, equivalencias/unidades, densidad vigente, autorización y persistencia server-side, disponibilidad física y conciliación. No existe autorización nueva para instalar o activar estos componentes. |
| Pendiente Roberto | Regla completa de corrección vinculada y sus efectos; granularidad y permisos para cambios en asignaciones ya pesadas; confirmación/cierre tras recuperación y tratamiento de listas, movimientos posteriores y jornada cerrada cuando el contrato operativo esté definido. No se interpreta una propuesta sintética como decisión productiva. |

## Evidencia y continuación

Con datos sintéticos pasaron las pruebas de varias asignaciones del mismo pedido y distintos camiones, estados sin pesada/parcial/completa, exceso, captura huérfana y referencia contradictoria, conservación de lecturas y trazabilidad, continuidad, revocación y cambio de identidad. La demo conserva pruebas de anulación, devolución parcial/acumulada, rechazo de exceso y corrección pendiente. TypeScript, builds separados, auditoría del bundle conectado y navegador aislado pasaron en 1366×768 y 1920×1080 para ambos perfiles. Las carpetas son de prueba y no son un paquete publicado. El detalle y resultados de CI deben verificarse para el SHA final.

Independiente de Alexis puede continuarse hoy con pruebas de interacción y accesibilidad de la revisión, escenarios sintéticos de incidentes y validación funcional offline, manteniendo las barreras. Conviene delegar a Codex 2, sin editar el frontend ni usar este worktree, la revisión de contratos selectivos y carreras de autorización, correspondencia comercial y contratos de persistencia/corrección, con sus pruebas aisladas y evidencia de permisos; no instalar ni leer datos reales sin autorización.

Para el entregable final son necesarios el desbloqueo de seguridad, contratos y alcances certificados, integración y CI sobre el SHA exacto, aceptación conectada con identidad autorizada y autorización expresa de publicación. Si esos requisitos no llegan, solo puede ofrecerse la revisión preoperativa publicada y la demo identificada, no afirmar un recorrido productivo completo.

Revalidación previa al push: la inspección de metadatos del proyecto Vercel `avelizafase2` indicó que no tiene vínculo Git; el workflow candidato versionado ejecuta CI y no contiene despliegue. Esta evidencia no acredita configuraciones externas ajenas al proyecto inspeccionado. No se cambió configuración ni se desplegó.

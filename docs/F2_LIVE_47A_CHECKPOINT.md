# F2-LIVE.47A — integración por fuente

Base `527a93075776a1e3dfb0375bba2975cbe39266af`, CI 47913766917. `selectiveOrderCandidate.ts` adapta exclusivamente en pruebas el DTO P07 propuesto por Data: valida jornada de candidatos, crea la solicitud individual con jornada y rechaza detalles incompletos o de otra identidad/fecha. Conserva nulos y requiere componentes M/H presentes con tipo válido. Reutiliza los parsers existentes y no envía peticiones ni está montado. La propuesta 47B usa `source=authorized_order_ids`, máximo 100 identificadores y estado orientativo `unknown`: identifica concesiones, no prueba cobertura ni confirmación comercial. Más de 100 concesiones implica respuesta parcial; falta paginación. Su integración deberá verificar individualmente esos IDs y no usar el filtro actual de confirmados para descartarlos. DTO y contrato finales requieren certificación de Data.

| Capacidad | Implementada | Conectada / persistente |
|---|---|---|
| Gestión, asignación, pesadas y tickets | Evaluación en memoria con historial y protecciones | No persistente ni ejecución física |
| Ventas | Lector actual acotado; adaptador selectivo propuesto probado con datos sintéticos | Contrato selectivo ampliado y concesiones pendientes de certificación/instalación |
| Rutas | Transporte NET-09 existente | Requiere permisos individuales vigentes; renovación/reversión en pruebas Data |
| Compras y almacén | Adaptadores y estados preparados | Contratos y acceso efectivos pendientes; no inferir stock |
| Programación P07 | Controladores y recuperación de recibos existentes; gestor independiente | Scope productivo y persistencia transaccional no acreditados; escrituras cerradas |

La nueva prueba sintética verifica fecha, identidad, estado de completitud, duplicados y ausencia/invalidez de M/H; no acredita autorización ni selectividad del servidor. El gestor de programación existente pasó su regresión sintética; no se construyó otro modelo ni se habilitó escritura.

Para aceptación conectada, por cada fuente Data debe comunicar DTO/versión, identidad, período, vigencia y cobertura, autorización y casos de denegación/revocación. Probar primero la fuente autorizada, cambio de sesión, cancelación y respuestas tardías, manteniendo las demás independientes. El recorrido de asignación/pesadas es simulado hasta que los contratos de ejecución y persistencia estén acreditados. No usar permisos administrativos como concesión de aplicación ni datos reales como fixtures.

La publicación Vercel requiere un SHA final certificado, bundle aislado y preflight, aceptación y autorización expresa. Los procedimientos y rollback de .40A/.42A son referencia, pero sus paquetes no certifican este SHA. No se realizó lectura comercial, modificación alojada ni despliegue.

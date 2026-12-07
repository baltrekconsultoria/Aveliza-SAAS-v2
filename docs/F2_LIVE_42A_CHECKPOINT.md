# F2-LIVE.42A — alineamiento de las cuatro vistas

Base `19b3022835cf119e4a0ac691c496f11d37e20461`, CI 47860487033. La publicación sigue siendo `cb769917`. La candidata y el staging de .40A se conservan; este incremento no despliega ni consulta datos comerciales.

## Comparación funcional

Se revisaron el documento visual de cuatro vistas, el mockup R3 y las imágenes originales R4a/R4b (`F2-LIVE22-referencias/word/media/image4.png` e `image5.png`). Las capturas operativas muestran tres balanzas, contexto de origen y siete listas; las marcas amarillas no se interpretan como reglas. Las pruebas de ambas aplicaciones usan datos sintéticos, no evidencian cobertura comercial.

| Vista | Perfil conectado | Demo sintética | Pendiente |
|---|---|---|---|
| Compras | Jornada y rutas autorizadas cuando el contrato y las concesiones lo permiten; guía consolidada y recepción no acreditadas. | Guía, ajuste, diferencia y presencia simulados separados de recepción. | Vínculo compra/ruta/tráiler, tipo de jaba y recepción reales; no hay diseño específico aprobado. |
| Grilla | Ya existe matriz de demanda por proveedor/producto con Cantidad, M/H y unidad originales; distribución bloqueada sin contrato. | Tabla de ejemplo con demanda, distribución y faltante; ahora permite editar desde la fila mediante el mismo comando versionado. | Matriz completa por zona y proveedor/producto, hora, tipos y correspondencias reales; no sumar unidades ni inventar valores. |
| Asignación R3 | Cuatro paneles y controles de evaluación; se añadió selección explícita de destino para trasladar sin arrastre, reutilizando validación e historial. Una asignación con pesada permanece bloqueada. | Cuatro paneles y secuencias separadas con datos ficticios. | Zonas, capacidades, persistencia y permisos operativos acreditados. |
| Pesadas R4 | Tres lecturas simuladas, contexto, selección de asignación y siete posiciones de ticket; enfoque de pesaje. | Mismo HMI, con devolución y anulación exclusivamente sintéticas. | Hardware, origen/disponibilidad física y comandos reales; significado no definido de marcas o controles no se inventa. |

El traslado explícito mantiene referencia, cantidad y desglose, crea el mismo movimiento de historial que el arrastre y no modifica asignaciones pesadas. La entrada de distribución en fila es una adaptación de la demo, no una autorización conectada. La tabla de demo no pretende reproducir todavía todas las columnas y agrupaciones de la matriz solicitada.

Las reglas de disponibilidad, equivalencia comercial, M/H de origen y cierre requieren contratos y decisiones acreditados. El «ok» comunicado de Roberto no resuelve individualmente las decisiones pendientes. Alexis/Data deben resolver permisos y acceso; Supabase Pro por sí solo no certifica el contrato ni habilita P06.

## Verificación y evidencia

La regresión integrada ejercita traslados explícitos entre dos tráileres, historial, bloqueo después de pesada y preservación de tickets. La demo verifica edición en fila y conserva el escenario 30 → 25 → 30/25/5 → 15+10 → 8+4. Las rutas de evidencia para ambas resoluciones y el resultado del CI corresponden al SHA final informado al cerrar; las carpetas de prueba son independientes de las de Juan. Las imágenes existentes de .40A sirven como antes y las generadas para .42A como después.

No se acredita accesibilidad completa ni un recorrido conectado productivo. Faltan aprobación de reglas de corrección y cierre, infraestructura/autorizaciones, integración y aceptación conectada con identidad individual. No habilitar servicios o publicar sin autorización expresa.

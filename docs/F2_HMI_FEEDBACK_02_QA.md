# F2 HMI Feedback 02 — QA local

## Reglas confirmadas

- Pesaje QA por jabas: cantidades enteras finitas de 1 a 10. El máximo de 10 es **provisional QA** y deberá pasar a configuración en un incremento posterior. No se truncan cantidades inválidas.
- Una captura requiere balanza online y estable, bruto estrictamente mayor que tara total, producto válido, densidad positiva, aves reales válidas, envase QA de catálogo y tara exacta del envase. Ningún editor numérico puede estar pendiente.
- La validación pura se ejecuta tanto para habilitar la captura como justo antes de crear el ID, snapshot, ticket o avance de escena. Los snapshots históricos no se migran ni modifican.

## Simulador y densidad

- Las tres escenas son estáticas y sólo avanzan tras una captura aceptada. Conservan lecturas offline e inestables y una lectura estable superior a 71 kg (la mayor tara de catálogo para 10 jabas).
- Los atajos conservan su selección al cambiar Jabas. Si Aves reales sigue propuesta automáticamente, se recalcula (M6: 10→60, 4→24). Una corrección manual se conserva y se anuncia junto a la cantidad teórica.
- No se generan pesos por editar jabas, producto, envase, pestaña ni tiempo.

## Unidades y envases

- No se encontró un modo explícito de pesaje por unidades. Por tanto, no se infiere desde cero, una jaba o producto; la excepción de densidad para unidades queda pendiente de diseño funcional.
- El selector rápido muestra sólo envases QA funcionales. El seleccionado usa contraste alto, `aria-pressed`, foco visible y texto; el no seleccionado usa fondo claro, texto oscuro y borde visible. “Otros envases QA” conserva el catálogo restante.

## Pruebas y riesgos

- La suite de elegibilidad cubre 1/4/5/10, rechazos 0/11/negativos/decimales/NaN/Infinity, tara 10×7=70, producto, densidad, envase, tara y editor pendiente.
- La suite del simulador recorre 20 avances, comprueba escenas estáticas y estados offline/inestable. Las suites HMI, atajos, tickets, movimientos, trazabilidad y proyección cubren no duplicación, snapshots y separación de evidencia.
- Estado de ejecución local: `npm run lint` pasó. La ejecución de `tsx` quedó pendiente por `ENOMEM` de Node; `npm run build` quedó bloqueado por permisos de lectura del sandbox al resolver `vite.config.ts`.
- Checklist manual: seleccionar M6 + envase M, editar 10→4 y comprobar 60→24; corregir Aves reales y repetir; intentar capturar sin producto/densidad/envase; intentar 0/11; completar 20 capturas válidas y navegar Movimientos, Trazabilidad y pestañas.
- Riesgo abierto: el límite de 10 todavía no es configurable y no existe contrato funcional para modo Unidades.


## Presentación HMI QA sobre R5

El teclado compacto aparece con un campo activo. La confirmación sigue siendo
explícita y el campo editado conserva sus límites y reglas previas. El panel
derecho presenta el contexto T1 de solo lectura y la secuencia de clientes en
secciones independientes.

La selección de cliente sigue siendo visual. Quedan pendientes del funcional
la identidad del camión, la asignación de módulo y las reglas documentadas de
elegibilidad de productos, atajos y envases. El HMI QA conserva sus catálogos
actuales y el modo SE, sin aplicar filtros por camión.

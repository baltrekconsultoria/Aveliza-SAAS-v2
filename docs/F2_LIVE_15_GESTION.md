# F2-LIVE.15 · Gestión integrada

- La navegación operativa se concentra en Gestión de pedidos, Pesadas y Almacén. Compras/rutas y las vistas individuales anteriores siguen disponibles en Herramientas de consulta; los perfiles sin permisos de despacho conservan sus vistas autorizadas.
- Desde Gestión se seleccionan pedidos verificados, se preparan asignaciones parciales en tarjetas de tráiler y se alterna Grilla/Camiones. Se conserva matriz M/H, ajuste, traslado, retiro, orden y Pesadas simuladas de sesión.
- El diagnóstico de carga y la búsqueda manual están plegados. En escritorio, los paneles R7 de cliente y tráiler tienen altura acotada y desplazamiento independiente. La ausencia de fecha, zona y equivalencias continúa explícita.
- La fecha de entrega solo se usa como jornada cuando el lector la acredita. Data confirmó el lector v8 y una muestra real, sin acreditar cobertura completa del día. Las cantidades confirmadas nulas o no positivas no permiten crear una asignación; preventa no las sustituye.
- El reporte de Almacén permite filtrar solo la página cargada; el total y la paginación siguen refiriéndose al reporte original, no a una disponibilidad física.
- Las lecturas y capturas de balanza siguen simuladas y en memoria. El HMI conserva la adaptación conectada; la integración completa de los controles originales y tickets avanzados permanece pendiente.
- Antes/después, con datos sintéticos y sin red externa: `dist/f2-live11-evidencia` contiene R7 archivado y el candidato anterior; `dist/f2-live15-evidencia/1366` y `dist/f2-live15-evidencia/1920` contienen el nuevo candidato. Las imágenes del funcional no estaban disponibles como archivos locales en esta sesión.
- Faltan zona/cliente acreditados, permisos y fuentes de compras/rutas, densidad ponderada vinculada y prueba conectada de extremo a extremo. El sitio público permanece en 5f16dac hasta autorización posterior.

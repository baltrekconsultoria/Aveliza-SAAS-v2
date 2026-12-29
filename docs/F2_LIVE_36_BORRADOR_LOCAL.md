# F2-LIVE.36 — borrador local

Base: 428acb7227ce13ff1fcd33f253807382e83f315f, CI previo 47711606074. El cambio de este documento no tiene commit ni CI.

Data identificó una consulta automática de pedidos en la jornada predeterminada, aun con la vista oculta. En este borrador la jornada comienza vacía, la carga automática exige vista activa y fecha válida, y las consultas de compras y rutas esperan una jornada. El lector general sin filtro de jornada está deshabilitado para este recorrido; la vigilancia de cierre de sesión y cambio de identidad sigue activa. Esto no convierte la selección de fecha en autorización server-side ni acredita el alcance de los demás lectores.

Pruebas sintéticas focalizadas de carga automática, recorrido integrado y jornada/abastecimiento aprobadas. La prueba histórica `f2LiveContinuity.qa.mjs` falla porque dependía de la herramienta de lectura general ahora deshabilitada: debe adaptarse conservando sus casos de continuidad y revocación. No hay CI del borrador ni validación conectada. No desplegar.

Durante la verificación, `npm run build` vació el directorio `dist` local por error. El paquete conectado F2-LIVE.35 fue reconstruido en una copia aislada del commit exacto, auditado y copiado de nuevo a `dist/f2-live35-connected`; su preflight pasó. La demo se reconstruyó desde el mismo commit en `dist/f2-live35-demo`. No se dispone de los manifiestos anteriores para demostrar identidad byte por byte con los paquetes eliminados. La recuperación de otros artefactos previos requiere revisión. La carpeta de publicación y el sitio estable no se modificaron.

Pendiente: completar la regresión histórica, comprobar visualización y límites de lectura manual, ejecutar CI y preparar un artefacto certificado con salida separada de `dist`. Data no ha acreditado aún las nuevas lecturas reales ni las concesiones de rutas.

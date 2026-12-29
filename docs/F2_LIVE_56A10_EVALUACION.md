# F56A.10: evaluación de cuatro vistas

El despliegue público anterior continúa siendo cb769917. Esta candidata incorpora dos distribuciones sintéticas por demanda, selección de rutas y asignaciones independientes, y preserva el vínculo asignación–distribución–origen. La sesión local QA recupera la programación y las capturas simuladas desde PostgreSQL aislado; no son pesadas físicas. Una captura bloquea la modificación ordinaria de su asignación.

La compilación web de evaluación es independiente: datos ficticios, operaciones en memoria, sin persistencia, sin acceso a fuentes comerciales ni puente QA. Reiniciar la página descarta la sesión. Los componentes comerciales M/H independientes y los límites conectados aún no están incorporados en este recorrido. No usar para operar.

En QA local: 30 de guía, carga ajustada 25, demanda 30, distribuciones 15 y 10, asignaciones a dos camiones y capturas simuladas 8 y 4. Se verifica recuperación, recibo incierto y origen de cada captura. La segunda distribución es un ejemplo explícito, no un vínculo comercial acreditado.

Pedidos P07 y rutas NET-09 siguen pendientes de habilitación real por Data; compras, disponibilidad física, persistencia PRODUCTIVE y captura física no están certificadas. La publicación web de evaluación requiere revisión del paquete y autorización concreta; usar una URL preview separada, sin promoción a producción.

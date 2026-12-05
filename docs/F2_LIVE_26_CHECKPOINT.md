# F2-LIVE.26 — checkpoint inicial

Base 34350faf785660d2923be056b142b8e289fffc9b, CI 47534929692 aprobado. La versión publicada sigue siendo 4b32538.

La frontera preparatoria de servicios puede descartar resultados cuando cambia la identidad o la generación de autorización durante una solicitud. Distingue denegación, conflicto y error de conexión; no concede acceso y el servidor sigue siendo responsable de autenticación, autorización y concurrencia. No se conectó ningún endpoint nuevo. Prueba aislada: sesión ausente, denegación server-side aun con perfil administrativo de ejemplo, conflicto, error de red, cambio de identidad, revocación, renovación normal y cambio de generación en objeto mutable.

Alexis: Data confirmó que la identidad existente tiene perfil administrator activo. El frontend permite la navegación general administrativa, pero el panel de compras consolidado y el contexto NET-09 se limitan a net09_viewer; además, Data confirmó que el verificador NET-09 exige ese perfil. No basta agregar concesiones al contrato actual. Una alternativa individual y revocable sigue pendiente; no se ha cambiado rol, backend ni permisos. P07, reporte y escritura requieren acreditación propia.

En la demo aislada se consumen los comandos de Data para presencia ficticia, cross-docking y devoluciones. La programación puede realizarse sin presencia; la ejecución simulada directa requiere presencia ficticia, vínculo de distribución, permisos de ejemplo y balanza estable. Una pesada vincula recepción y salida de la fixture sin generar stock. La observación excesiva se conserva para revisión sin ejecutar la salida. La solicitud de devolución no repone saldo; la devolución pesada sintética conserva la original y crea un evento pendiente de conciliación, sin calcular ni modificar un saldo físico real. Una anulación por error no repone saldo. El modo desde almacén aparece, pero su ejecución está bloqueada hasta contar con contrato de disponibilidad.

La suite de Data suma 46 pruebas aprobadas; se verificaron TypeScript focalizado, compilación y recorrido sintético en 1366 × 768 y 1920 × 1080, incluyendo solicitud y devolución pesada. No se ha probado devolución física real ni autorización real con Alexis. Los controles, presencia y balanzas de la demo no acreditan hechos o permisos reales.

Pendientes: compras v2 y demanda conectadas con concesiones acreditadas, redistribución mediante bindings, proyección de saldo de devolución validada, ejecución desde almacén, cierre de lista, adaptación visual R4a/R4b y persistencia. No se ha publicado ni modificado servicios.

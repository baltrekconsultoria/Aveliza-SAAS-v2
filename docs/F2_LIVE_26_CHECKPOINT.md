# F2-LIVE.26 — checkpoint inicial

Base 34350faf785660d2923be056b142b8e289fffc9b, CI 47534929692 aprobado. La versión publicada sigue siendo 4b32538.

La frontera preparatoria de servicios puede descartar resultados cuando cambia la identidad o la generación de autorización durante una solicitud. Distingue denegación, conflicto y error de conexión; no concede acceso y el servidor sigue siendo responsable de autenticación, autorización y concurrencia. No se conectó ningún endpoint nuevo. Prueba aislada: sesión ausente, denegación server-side aun con perfil administrativo de ejemplo, conflicto, error de red, cambio de identidad, revocación, renovación normal y cambio de generación en objeto mutable.

Alexis: Data confirmó que la identidad existente tiene perfil administrator activo. El frontend permite la navegación general administrativa, pero el panel de compras consolidado y el contexto NET-09 se limitan a net09_viewer; además, Data confirmó que el verificador NET-09 exige ese perfil. No basta agregar concesiones al contrato actual. Una alternativa individual y revocable sigue pendiente; no se ha cambiado rol, backend ni permisos. P07, reporte y escritura requieren acreditación propia.

Cross-docking, devoluciones, disponibilidad física, redistribución y compras v2 están pendientes de comandos compartidos o contratos certificados de Data. Una solicitud de devolución no es devolución física; una anulación por error no repone saldo. No se ha publicado ni modificado servicios.

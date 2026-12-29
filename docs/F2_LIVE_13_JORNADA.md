# F2-LIVE.13 · Jornada y balance

- La lectura individual acepta opcionalmente `delivery_date` como fecha calendario válida `YYYY-MM-DD`; un valor inválido invalida esa respuesta. No usa fecha de modificación. La extensión aún no está desplegada.
- Solo las órdenes cuya fecha acreditada coincide con la jornada entran en su balance. Las órdenes completas sin fecha se muestran como respaldo separado y no se suman al balance diario; los candidatos de cabecera siguen identificados como no verificados. Las fechas de otras jornadas no aparecen en el tablero de la jornada.
- El selector se bloquea mientras existan asignaciones, un editor abierto o capturas, para no mezclar ni descartar datos de evaluación. Los datos permanecen en memoria y se limpian al cerrar sesión o perder autorización.
- El balance distingue venta confirmada original, jabas asignadas y pesadas simuladas; cuando la unidad acreditada ya es JABAS la conserva como equivalente. Para aves/UND no calcula sin correspondencia y densidad acreditadas. Compras previstas, recibidas y diferencia quedan no disponibles.
- Zonas y agrupación por cliente requieren el contrato autorizado y resolución unívoca por nombre. No se activa una correspondencia ni se calcula disponibilidad física con los datos actuales.
- Data confirmó que fecha, zona y concesiones siguen pendientes de despliegue o autorización; la réplica histórica no se toca. Vercel y sus artefactos se conservan sin publicación.

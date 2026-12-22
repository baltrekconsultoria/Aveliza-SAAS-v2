# AVZ-PES-02C y AVZ-MAE-01A — checkpoint local

Base 718e049, rama codex/avz-pes-01. No instalado, fusionado ni publicado. El checkpoint operativo 1a4f576 difiere de cfe6b3a solo en docs/HANDOFF.md; el código certificado sigue siendo deb09d5. El cierre y QA final de Claude deben confirmarse antes de integrar.

## Sede y capturas

El candidato 20261221100000 agrega un bloqueo compartido transaccional del conjunto de sedes activas y bloqueos compartidos ordenados por actor/titular antes de comprobar sede en una consulta privada VOLATILE. Los triggers de site_users participan con bloqueo exclusivo por actor y los cambios relevantes de sites con exclusivo del conjunto. Las capturas comparten el bloqueo entre sí; una modificación de otro actor no bloqueó la prueba. Las otras escrituras de metadatos que no cambian identidad/sede o disponibilidad no toman el bloqueo exclusivo.

PostgreSQL 17 sintético: cambio explícito, inserción de asignación durante fallback, activación de segunda sede y captura primero contra cambio de sede: PASS; actor diferente: no esperó. PES-02 y el protocolo de sede se revirtieron al terminar. El orden de bloqueo entre transacciones administrativas que cambien múltiples sedes y actores debe revisarse con el flujo administrativo efectivo; PostgreSQL puede resolver un deadlock abortando una de ellas. La prueba no acredita Auth/PostgREST remoto. La consulta administrativa autorizada de solo lectura reportó UTF8 / en_US.UTF-8 como collation y ctype de la base remota.

## Maestros independientes

20261221110000 propone f2_vehicles, f2_drivers, asociaciones explícitas por sede y periodos de relación chofer-vehículo; RLS de administración y concesiones por columna son candidatas, sin cambios reales. La disponibilidad se verifica al iniciar una relación; el periodo cerrado solo se conserva. No se impone exclusividad ni obligatoriedad chofer-vehículo. La administración básica está en T2Masters.tsx, detrás de VITE_F2_T2_MASTERS=true y rol administrator; el servidor también valida acceso. La selección T2 usa IDs con prefijo t2:, las referencias históricas T1 sin cambios siguen siendo válidas y se rechazan nuevas asignaciones T1 y el selector muestra el catálogo T2. Esto se implementa mediante un sucesor de dos funciones de T2-11, sin modificar su candidato certificado. Requiere examen de compatibilidad y coordinación de despliegue. La reversión restaura las funciones T1 y se niega si existen datos de maestros T2 o referencias T2 en sesiones/historial; nunca elimina registros utilizados automáticamente.

La relación chofer-vehículo se administra y conserva como historial, pero la selección del chofer en cada confirmación aún no está enlazada: requiere decidir si es obligatoria y cómo fijar el dato en el snapshot. No se ha cargado el Excel. Revisar manejo de actualización concurrente de disponibilidad y relación antes de su uso operativo.

## Pruebas y pendiente

PG17: RLS/administración, opciones por sede, vínculo e historial, referencias T1, vehículo T2 -> guardar -> confirmar -> captura, carreras de sede y reversiones PASS. La reversión de maestros rechazó datos y pasó con tablas sintéticas vacías. UI JSDOM: alta, capacidad, sedes, relación y cierre PASS; regresión f2T2Board y f2LiveSession PASS. Tipos focalizados y build:f2-live con bandera desactivada y activada localmente PASS (avisos Vite de tamaño de bundles). No hay CI remota, prueba Auth/PostgREST real, QA funcional ni revisión visual con usuario.

Estimación actual para MAE-01A acotado: desarrollo total 20–30 h y pruebas 10–14 h; a partir de este checkpoint se estiman 8–14 h de desarrollo y 8–12 h de pruebas adicionales. Dependencias funcionales: selección del Excel de Roberto, reglas de chofer/vehículo, capacidad y roles/sedes; prever 2–4 h de revisión conjunta además del tiempo de espera. Importación real, conciliación de históricos y eventuales requisitos multi-sede pueden ampliar la estimación.

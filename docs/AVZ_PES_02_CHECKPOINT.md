# AVZ-PES-02 — protección de capturas de evaluación

Base eb50b25, rama codex/avz-pes-01. Candidato local sin instalar ni publicar.

## Contrato

20261219100000_f2_evaluation_confirmed_capture agrega un disparador a session_current y requiere el candidato AVZ-T2-11 20261218100000, las tablas de sedes y la persistencia de jornada compartida 20261216250000. Una captura nueva solo pasa si la revisión ya persistida para el titular y jornada contiene la asignación intacta y el camión confirmado; el camión, pedido y línea de la captura deben coincidir. Quien guarda necesita actor_scope y pertenencia o supervisión vigente en la misma jornada y sede que el titular. Confirmación y primera captura no pueden ocurrir en un mismo guardado. El UPSERT revisa la fila ya guardada en las fases INSERT y UPDATE. La captura y su asignación siguen protegidas por los validadores originales; las capturas históricas no se rechazan retroactivamente.

La sesión compartida existente permite que el miembro autorizado guarde sobre la sesión del titular, bajo su propia identidad y permisos de pedidos/rutas. No se agregan concesiones ni se crea otra persistencia. La serialización por titular, revisión esperada y recibo siguen siendo los mecanismos originales.

## Validación local

PostgreSQL 18: aceptación, rechazo por ausencia de confirmación y confirmación en el mismo guardado, diferencias de camión/pedido/línea, inexistencia, acceso compartido, cambio de plan, recarga, otra sede/jornada y miembro revocado; dos carreras (captura/captura y confirmación/captura), con conflicto de revisión y reintento tras recarga; reversión aplicada al final. Se reutilizó la instancia local f56a7-isolated-pg y una base sintética separada. No hubo prueba conectada.

Compilaciones npm run build y npm run build:f2-live: PASS, con avisos de tamaño de bundles/importaciones de Vite. Pruebas f2T2Board, f2LiveSession y confirmedWeighingQueue: PASS. La fixture previa f2_truck_confirmation llegó a su aserción final pero falló en PG18 local: densidades de proveedor am=[] en vez de [8,9]; las demás salidas listadas coincidieron. No atribuir certificación integral de esa regresión hasta repetir en un entorno de referencia. PostgreSQL 17/CI y Auth/PostgREST real no se ejecutaron.

## Límites y siguiente paso

La instalación depende del cierre y la versión efectiva de AVZ-T2-11. Validar primero capturas históricas y estrategia de despliegue/reversión; revertir este candidato antes de retirar la confirmación T2. La prueba usa concesiones sintéticas y no acredita permisos reales ni el ciclo de revocación concurrente: require_scope bloquea actor_scope, pero membresías y cambios de sede no comparten todavía un protocolo de bloqueo demostrado con sus revocadores. La protección es de evaluación, no acredita hardware, stock ni movimientos productivos. Conciliar rama y contrato con Claude antes de integrar o publicar.

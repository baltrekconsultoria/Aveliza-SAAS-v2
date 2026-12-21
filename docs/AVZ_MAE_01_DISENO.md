# AVZ-MAE-01 — propuesta de maestros T2 independientes

Solo diseño. Roberto solicita vehículos y choferes independientes para T2. Se conocen 78 vehículos y 49 choferes en el origen T1, pero todavía no se ha recibido ni revisado la selección definitiva; no son cantidades a importar automáticamente.

## Diseño propuesto

Dos catálogos propios T2 con identificadores estables independientes: vehículo (placa normalizada, capacidad en jabas nullable, estado activo/inactivo/mantenimiento, descripción y auditoría) y chofer (nombre, documento, licencia, categoría, contacto mínimo, estado y auditoría). Unicidad y validación se aplican dentro de T2; no se comparte el registro ni la clave operacional de T1. Inactivar conserva referencias; no borrar registros usados. Capacidad desconocida se muestra como no configurada, sin inventar cero como capacidad real.

Reutilizar los patrones de formularios y listas de T1 y extraer validaciones puras solo donde sea razonable; crear repositorios, DTO y políticas T2 propios. T1 contiene drivers, fleet_units y driver_fleet_assignments: sus repositorios escriben directamente esas tablas y no se deben reutilizar sin adaptación. La relación chofer-vehículo debe ser una asignación T2 independiente, con vigencia y cierre histórico; no imponer exclusividad global ni obligatoriedad hasta confirmar la regla operativa. La reactivación puede seguir ADR 0006: nuevo periodo, no reabrir el histórico.

Disponibilidad: proponer una asociación explícita vehículo/sede y chofer/sede, soportando varias sedes solo si operación lo confirma. Lectura limitada al actor y jornada/sede autorizados; administración reservada al rol que se defina, con RLS y verificaciones server-side. La zona comercial no es sede. La ausencia de sede no significa disponibilidad global.

## Carga inicial

Esperar el Excel validado por Roberto. Preparar importación en dos fases: previsualización sin escritura, normalización y detección de duplicados/conflictos (placa, documento, licencia, estado, capacidad y sede); después importación transaccional autorizada solo de filas aceptadas, con identificador de lote, auditoría e idempotencia. No inferir selecciones, capacidades, asociaciones ni actualizar T1. Mantener el identificador T1 opcional solo como procedencia de importación, sin FK operacional ni sincronización automática. Resolver correcciones y discrepancias antes de ejecutar.

## Impacto en asignación y pesaje

Hoy useFleetVehicles usa f2_eval_vehicles y T2-11 valida IDs con f2_eval_vehicle_active/f2_eval_vehicle_list sobre public.fleet_units; los snapshots guardan trailerVehicles como referencia de vehículo. Preparar un sucesor versionado de contrato y validador para IDs T2 y sede, sin editar el candidato T2-11 certificado. No reinterpretar UUID T1 existentes como UUID T2: conservar referencia histórica tipada y datos identificativos al confirmar; migrar o mapear solo mediante una decisión y procedimiento explícitos. La unicidad de camión entre sesiones y las comparaciones same_truck deben contemplar el tipo de origen y los casos heredados; pruebas de colisión, cambios de placa, inactivación y recarga son obligatorias. La capacidad provisional y su tratamiento al confirmar deben mantenerse hasta nueva decisión funcional.

El chofer podrá seleccionarse de forma independiente del vehículo; su obligatoriedad, asociación predeterminada y momento de fijación deben acordarse. Pesaje debe recibir identificadores y etiquetas de la confirmación guardada, no consultar un maestro mutable para reconstruir el pasado. No modificar capturas ni históricos.

## Archivos y dependencias previstos

- Referencias T1 para formularios/listas: src/features/fleetUnits/{FleetUnitFormModal,FleetUnitList}.tsx y src/features/drivers/{DriverFormModal,DriverList}.tsx; tipos src/types/fleetCloud.ts. No reutilizar sus repositorios para escribir T2.
- Nueva capa T2: modelo/repositorios, administración, migraciones candidatas con reversión y pruebas de roles/sedes/importación. No se crean tablas en esta preparación.
- Integración: src/f2Live/useSharedTrucks.ts, T2AssignmentBoard.tsx, SalesWorkspace.tsx y t2Assignment.ts; sucesor SQL de f2_eval_vehicles y controles de confirmación, más proyección de Pesadas de AVZ-PES-01/02.
- Depende del cierre de AVZ-T2-11, del protocolo de sede pendiente en PES-02B, del Excel aceptado y de decisiones sobre roles, sedes, vínculo chofer-vehículo y capacidad.

Estimación inicial: 6–10 días de desarrollo y QA sintético para maestros, gestión, carga revisable e integración de evaluación; sumar 1–3 días de pruebas de aceptación y despliegue coordinado, además de la espera de selección y definiciones. La migración de históricos y reglas multi-sede pueden ampliar el rango.

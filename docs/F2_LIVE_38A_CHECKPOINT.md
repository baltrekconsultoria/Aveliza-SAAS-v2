# F2-LIVE.38A — historial de programación en sesión

Base `906018ecb3e8a1efec04c8c4cba21620f9504a98`, CI `47839312133` aprobado; versión publicada `cb769917ebe6443e85a64dac6bd9b8be50d8478d`. Este incremento no está publicado y requiere CI para su propio SHA.

El perfil conectado de evaluación conserva en memoria un historial secuencial de creación, modificación M/H, ajuste, traslado, orden y retiro. Cada cambio guarda referencia de asignación y valores anteriores y posteriores, incluida posición; ajustes y retiros requieren motivo. No es auditoría persistente ni certifica la identidad administrativa. El historial se limpia con el resto del estado ante cierre de sesión, cambio de identidad o denegación. Mientras exista historial se bloquea el cambio de jornada para evitar mezclar estados; para iniciar otra jornada se debe comenzar una nueva sesión de evaluación.

No se ajusta una cantidad cuando los componentes conocidos M/H son incompatibles con ella. Una discrepancia introducida al editar el desglose se muestra y bloquea la captura; los valores desconocidos no se convierten en cero. El ajuste no convierte unidades comerciales. Se conserva el bloqueo sobre ajustes, retiros, deshacer y traslados de asignaciones con pesadas simuladas.

La conciliación de capacidad permanece bloqueada en el perfil conectado: las asignaciones en memoria no acreditan capacidad, disponibilidad física ni vínculos de abastecimiento. El modelo sintético separado no se importa al bundle conectado. No se activaron contratos, permisos, persistencia ni lecturas adicionales.

La prueba integrada verifica ajuste con motivo, rechazo de M/H incompatible, retiro con y sin motivo, deshacer de una asignación pesada, conservación del ticket y limpieza del historial tras revocación y cambio de identidad. Las pruebas siguen siendo sintéticas; no acreditan un recorrido conectado o la autorización productiva de correcciones.

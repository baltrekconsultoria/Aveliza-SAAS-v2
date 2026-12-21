# AVZ-PES-01 — integración local de Pesadas de evaluación

Base cfe6b3a (código deb09d5), rama codex/avz-pes-01. No fusionado ni publicado.

La estación consume confirmedTruckContract a partir de una instantánea de evaluación reconocida por respuesta de guardado de confirmación, recibo o recuperación validada. La proyección mantiene orden de salida/entregas, identidad y cantidades; compara cada línea guardada con la asignación actual y excluye el camión cuya confirmación sigue pendiente. La misma barrera de cliente se aplica a toda captura de la sesión. No se modificó el candidato SQL.

Pruebas sintéticas: proyección, orden, identidad, unidades, diferencias locales, solicitud pendiente, rechazo, confirmación reconocida y recarga montada; regresiones de sesión y cálculos. Tipos focalizados de SalesWorkspace y proyección.

Pendiente: AVZ-T2-11 debe cerrarse y verificar instalación y habilitación antes de integrar. La barrera cliente no sustituye control transaccional en servidor de confirmación, pertenencia, concurrencia e inmutabilidad de pesadas. El acceso entre el asignador y el pesador requiere probar jornada compartida, identidad y permisos; f2_eval_truck_status solo ofrece agregados. La estación sigue siendo evaluación con simulador; no certifica captura física, stock ni movimientos. Verificar integración con el SHA que resulte del trabajo concurrente de Claude; no fusionar ni publicar sin coordinación.

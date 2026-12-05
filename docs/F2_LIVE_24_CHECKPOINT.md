# F2-LIVE.24 — checkpoint de evaluación sintética

Base de continuidad: F2-LIVE.23, commit 9becf0f7c8146cd8f070182eed4e1f946367031a y CI 47528914835 aprobado. La web estable continúa en 4b32538.

El adaptador sintético acepta varias demandas y distribuciones independientes; la asignación, su traslado, liberación y orden se vinculan a la demanda correcta por identificadores del DTO. El HMI recibe pedido, línea y secuencia correspondientes a cada asignación. En Grilla puede incorporarse explícitamente otro pedido ficticio y distribuirlo sin cambiar el original. Una prueba local crea dos órdenes y las asigna a un camión, reordena la atención y conserva el caso 30/25/5/15+10/8+4.

Se incorporaron los comandos compartidos de Data para eventos sintéticos de recepción y anulación. La demo conserva los eventos al navegar: requiere motivo y permiso simulado; lista cerrada o movimiento posterior requiere aprobación simulada de supervisor y jornada cerrada requiere autoridad superior simulada y fecha posterior. No se captura ni verifica ningún PIN real. La anulación conserva la lectura original y deja la conciliación pendiente; los totales siguen incluyendo la lectura hasta que se defina esa conciliación. La guía opcional queda en el navegador sin subirse ni persistirse; solo se conserva una referencia ficticia en el evento.

Data entregó además un comando sintético de ajuste con historial, pero el control de ajuste anterior todavía utiliza el modelo previo: falta conectarlo al nuevo historial sin alterar la guía ni duplicar estado. El comando está cubierto por pruebas, no conectado a la interfaz. También quedan pendientes historial completo de programación, redistribución acreditada entre proveedores, acciones por zona/pedido completo y adaptación visual completa R4a/R4b. La corrección vinculada no ejecuta devoluciones ni recalcula saldos. Los estados y roles de la demo no son permisos reales; las guardias posteriores a pesada siguen siendo provisionales.

Validación de este avance: 36 pruebas de los modelos y comandos sintéticos, prueba del adaptador, TypeScript focalizado, compilación de la demo y recorrido en navegador a 1366 × 768 y 1920 × 1080. El recorrido incluye permiso denegado, recepción simulada, conservación al navegar y anulación simulada conservando el original. El caso 30/25/5/15+10/8+4 y la incidencia por exceso se mantienen.

No se han modificado Supabase, SharePoint, PERSIST-07, P06 ni Vercel. Ningún cambio se ha desplegado.

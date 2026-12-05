# F2-LIVE.24 — checkpoint de evaluación sintética

Base de continuidad: F2-LIVE.23, commit 9becf0f7c8146cd8f070182eed4e1f946367031a y CI 47528914835 aprobado. La web estable continúa en 4b32538.

El adaptador sintético acepta varias demandas y distribuciones independientes; la asignación, su traslado, liberación y orden se vinculan a la demanda correcta por identificadores del DTO. El HMI recibe pedido, línea y secuencia correspondientes a cada asignación. En Grilla puede incorporarse explícitamente otro pedido ficticio y distribuirlo sin cambiar el original. Una prueba local crea dos órdenes y las asigna a un camión, reordena la atención y conserva el caso 30/25/5/15+10/8+4.

Al registrar este checkpoint siguen pendientes los comandos compartidos de Data para recepción y guía, historial, permisos sintéticos y anulación/corrección. Hasta que estén acordados, no se interpreta la propuesta de DTO como autorización ni se habilitan operaciones conectadas. La revisión visual completa R4a/R4b y las pruebas de permisos/estados siguen pendientes.

No se han modificado Supabase, SharePoint, PERSIST-07, P06 ni Vercel. Ningún cambio se ha desplegado.

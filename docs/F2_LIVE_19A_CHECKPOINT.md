# F2-LIVE.19A - checkpoint parcial de cantidades comerciales

La version publicada fc86333 se conserva. Este trabajo es parcial y no es candidato de despliegue hasta acreditar la aplicabilidad por producto y distinguir nulos de vacios en el origen.

El modelo conserva Cantidad, Macho y Hembra como componentes independientes, unidad y procedencia. Un valor numerico observado se conserva; null se marca no acreditado, un campo ausente no proyectado y un valor negativo o invalido se marca invalido. No se utiliza preventa ni se suma M+H para sustituir Cantidad. El balance separa unidades y jabas asignadas en memoria.

La asignacion no se ha ampliado a lineas con solo M/H positivo. El lector v13 no entrega el alcance aplicable al producto ni prueba si un null es vacio u omision. Los casos mixtos conocidos, invalidos y cantidad positiva con M/H sin acreditar quedan bloqueados. La regla sintetica de elegibilidad acepta un alcance explicito solo para pruebas; NO esta conectada al frontend y no acredita un contrato de backend.

Pendiente de Data/funcional: contrato que acredite campos realmente vacios frente a omitidos y componentes aplicables por producto, incluidos mixtos. Sin ese contrato no se debe concluir que la elegibilidad solicitada esta implementada. Compras consolidadas y conversion por densidad siguen en su frente, no instaladas por este incremento.

Pruebas locales: componentes y elegibilidad sintetica, balance, asignaciones, continuidad, HMI y TypeScript focalizado. La evidencia de geometria y HMI se genero con datos sinteticos y red externa bloqueada. No se han usado datos reales como fixtures ni modificado servicios.

# Actualización F2-LIVE.19B — publicado

El 04/12 se publicó 4b32538ca8cd49d29b6c9928c08fd7a7ec87343f, CI 47409086273 intento 2 aprobado, deployment dpl_BnHFfxkPauqNzFct2ZDj8oFo6jeE. La RPC de compras consolidada está conectada para el alcance individual autorizado; Data verificó cuatro compras y siete líneas. La cobertura de la jornada, recepción física y asignación global siguen sin acreditarse. La elegibilidad M/H permanece bloqueada. El texto siguiente describe un checkpoint anterior y no el estado publicado.
# F2-LIVE.19B - preparacion aislada, no publicable

El punto publicado continua siendo fc86333. Este checkpoint no conecta una RPC nueva ni activa la elegibilidad comercial por categorias.

Regla confirmada: Cantidad positiva simultanea con Macho o Hembra positivo es inconsistencia y bloquea la asignacion. Macho y Hembra pueden coexistir cuando el producto lo permita. La prueba sintetica verifica que null y omision no se convierten en cero. La clasificacion funcional preparada distingue pollo vivo/pelado de gallinas/brasa/pechugas/patas, pero no se deduce desde nombres; falta el mapa de codigos acreditado por Data. La regla sintetica de elegibilidad permanece desconectada.

El borrador de compras tiene validador, deduplicacion de identidades, control de fecha y version por paginas y una vista aislada. La cobertura no se presenta como jornada completa, la recepcion es no acreditada y la asignacion por linea es no determinada. No invoca Supabase ni se incorpora a Gestion. Data indico que el nombre y el DTO aun no son estables y que la instalacion requiere acotar identidad y acreditar el vinculo por linea.

El borrador de component_source_status distingue value, graph_null, omitted e invalid; graph_null y omitted no acreditan cero. Es un validador aislado sin conexion al lector y requiere evidencia Graph, autorizacion y contrato final. 

No se han modificado Supabase, permisos ni PERSIST-07; fc86333 sigue siendo la referencia publicada. Al recibir contratos acreditados se debera revisar y ajustar los validadores, integrar la lectura y estados de sesion, probar el vencimiento y el cambio de jornada, conectar la elegibilidad segun productos reales y solo entonces certificar un candidato consolidado.

Se preparo un controlador de lectura aislado con puertos inyectados, sin binding RPC. Sus pruebas sinteticas cubren renovacion del mismo usuario, rechazo anonimo, revocacion, cambio de identidad y cancelacion de jornada; al fallar no devuelve las paginas parciales. No sustituye la validacion de sesion y concesion real del contrato final.

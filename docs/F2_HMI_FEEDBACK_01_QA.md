# F2-HMI-FEEDBACK-01 — handoff QA

## Cambios

- Las balanzas simuladas ya no usan temporizador. Una captura válida congela primero su snapshot y luego avanza una escena completa y determinista de las tres balanzas. Cada escena conserva al menos una balanza online, estable y con peso bruto positivo; la secuencia incluye lecturas offline e inestables sin agotar la disponibilidad.
- Las listas abiertas separan acciones: **Seleccionar lista** activa el ticket sin abrir modal; **Ver detalles** abre el modal del ticket ya activo. Cada tarjeta incluye una tabla compacta de sus snapshots reales (producto, neto, jabas, aves y envase).
- La Hoja de despacho QA ahora permite ordenar zonas y clientes con botones Subir/Bajar, muestra posiciones `1`, `1.1`, etc., y puede restaurar el orden inicial. Es estado local, efímero y no afecta al tablero de camiones.
- FIX01 reemplaza el orden obligatorio por cliente por un orden individual de renglones dentro de cada zona. Incluye Subir/Bajar fila, conserva IDs y zona, y no modifica cantidades, proveedores, totales ni deltas.
- El teclado táctil M/H permanece visible junto a la secuencia, se muestra inactivo con instrucciones sin celda seleccionada y comparte la misma validación y confirmación que Enter, Tab, Shift+Tab y Escape. Los controles de orden tienen iconos, etiquetas accesibles, contraste, foco visible y estados disabled claros. En el HMI los valores visibles también abren el editor numérico existente al tocarlos, sin quitar los botones Editar.
- FIX03: los valores visibles de Jabas, Tara kg, Aves/jaba y Aves reales son ahora salidas de solo lectura. Sólo el botón **Editar** correspondiente abre el único buffer temporal; confirmar aplica únicamente ese campo y cancelar descarta el buffer sin cambiar capturas ni snapshots. La secuencia de despacho usa desplazamiento interno horizontal, controles de contraste explícito y un teclado con acciones en una fila independiente para evitar el recorte de Confirmar.

## QA manual

1. Capture una balanza válida repetidamente: compruebe que las tres lecturas pueden cambiar como escena completa, que siempre queda una balanza disponible y que el snapshot anterior no cambia.
2. Seleccione Lista 4 y luego Lista 5: no debe abrirse detalle y sólo la última queda activa. Pulse Ver detalles y cierre el modal: la lista sigue activa.
3. Asocie varias capturas: compruebe tabla y resumen de la lista; cierre el ticket y revise el historial.
4. En Hoja de despacho, reordene zonas y filas, verifique posiciones y totales (130 distribuido, delta -2), y use Restaurar orden inicial. Pruebe el teclado táctil en una celda M/H y cancele una edición para comprobar que no cambia el valor.
5. Con una celda editándose, confirme o cancele antes de reordenar. Enter, Tab/Shift+Tab y Escape conservan su comportamiento.
6. En el HMI, pruebe click, teclado, pegado, rueda y flechas sobre los cuatro valores sin pulsar Editar: ninguno debe cambiar. Abra cada editor con su botón Editar, confirme una vez, cancele otra prueba y compruebe que las capturas históricas no cambian.

## Límites

No hay persistencia, hardware, inventario ni integración de la secuencia con el tablero. La conexión futura Hoja → Tablero queda como backlog. Los fixtures no contienen una categoría inequívoca `SC`; no se inventaron códigos ni colores. Los productos existentes se presentan con estilo neutral.

## Despliegue

Recomendado únicamente para entorno QA. No generar ZIP, desplegar ni promover sin retest local de las suites pendientes si el entorno devuelve ENOMEM.

## Barra QA

Se evaluó una versión compacta del aviso superior “QA - Fase 2”. Su compactación pertenece al shell global; no se incluye en FIX03 para no modificar Auth ni Routing y para conservar el identificador de entorno y sus advertencias.

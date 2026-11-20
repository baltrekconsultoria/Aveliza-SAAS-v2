# Aveliza F2 · Flota T2 MOCK y snapshots de carga

## Códigos propuestos y configuración

La convención inicial genera `MOCK:T2:UNIDAD:01`, `MOCK:T2:CARRETA:01`, `MOCK:T2:CHOFER:01` y `MOCK:T2:CARGA:01`. `formatMockT2FleetCode` recibe el prefijo, separador, etiquetas por tipo y ancho de secuencia. Los códigos son etiquetas configurables. El ID técnico se asigna por separado y se interpreta dentro del ámbito MOCK T2. Cambiar un código no cambia la identidad. El catálogo rechaza códigos duplicados incluso si difieren solo en mayúsculas. Las cargas fijadas también validan la unicidad de ID y código dentro de su ámbito.

## Vigencia, capacidad y snapshot

- La propuesta recibe una ventana explícita y acreditada de inicio inclusivo y fin exclusivo. Una sola asignación activa debe cubrirla entera. El chequeo de superposición usa las identidades de unidad, chofer y carreta de las cargas ya fijadas, incluso si su asignación vigente cambió. Dos cargas que se tocan en el límite pueden usar la misma unidad.
- La capacidad nominal es la acreditada en el catálogo de cada recurso. Para un camión, la capacidad efectiva parte de la unidad y suma la capacidad de la carreta si se incorpora una compatible y acreditada. Un tracto requiere una carreta compatible y usa la capacidad de esta. Cada dimensión se resuelve por separado y conserva `null` cuando falta un dato.
- La carga calculada consume resultados por grupo del corte 1. Distingue jabas y kg. Un peso acreditado de toda la carga sustituye la estimación de kg por grupo. Si una dimensión carece de datos, se informa como indeterminada. Una sobrecarga calculada requiere aceptación explícita vinculada a los datos revisados. Cambiar recursos, ventana, carga, densidad o capacidad invalida esa aceptación.
- Fijar la carga copia la ventana, asignación, unidad, chofer, carreta, capacidades y evidencias. El snapshot conserva esas revisiones aunque cambie el catálogo. La operación solo fija recursos en memoria.

## Puntos de integración

El borrador conserva la referencia de la proyección B1, claves de recibos B2 y resultados de cálculo del corte 1. Quien integre el editor deberá resolver las claves contra el ledger B2 y verificar la vigencia de las versiones antes de combinar las vistas. La existencia física sigue en el inventario del corte 2. Inspeccionar, descartar o fijar la selección de flota no cambia reservas ni existencia física. El contrato de flota no ejecuta salidas, devoluciones, escrituras ni persistencia.

Quedan por acreditar las fuentes de flota T2, los códigos definitivos, el responsable de asignación, las ventanas operativas y la compatibilidad por unidad/carreta. Las ventanas simuladas no definen turnos ni horarios de operación.

[Especificación B3-B](WAREHOUSE_T2_F2_B3B_SPEC.md) · [Patrón estructural T1](FLEET.md) · [Contrato de flota MOCK](../src/features/warehouseT2/warehouseT2MockFleet.ts) · [Contrato de carga MOCK](../src/features/warehouseT2/warehouseT2MockFleetLoad.ts)

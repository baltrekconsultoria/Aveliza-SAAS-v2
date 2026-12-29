# AVZ-FUN-06A: pedido adicional desde Pesadas (interfaz preparada)

> **Actualización 23/12 (FUN-06):** la interfaz quedó conectada al servidor y cada pesada se guarda, acredita y reserva al registrarla. El borrador local descrito abajo se reemplazó. Contrato, instalación y límites vigentes: [AVZ_FUN_03_06_INSTALL.md](AVZ_FUN_03_06_INSTALL.md).

**Sin publicar y sin persistencia.** Se activa solo con `VITE_F2_ADDITIONAL_ORDER=true`, que ninguna compilación
publicada define. Sin esa opción no aparece el botón y el panel no entra en el paquete.

## Confirmado por Roberto

El pesador crea directamente el pedido adicional y elige al cliente. Productos y cantidades salen de las pesadas
registradas. El pedido queda vinculado a sus pesadas, ticket y carga. No requiere registro previo en Comercial.
Las condiciones de pago quedan para el futuro módulo de Ventas.

## Qué hace hoy la pantalla

Pesadas → **PEDIDO ADICIONAL**: cliente, camión confirmado y abierto (sin carga cerrada ni salida autorizada),
producto, ave y densidad, envase, jabas y lectura de balanza. Muestra las pesadas y las cantidades efectivamente
pesadas, marcadas como pedido adicional sin referencia comercial. El borrador no se guarda, no reserva, no emite
ticket y se pierde al salir de Pesadas. No toca las listas ni las pesadas de los pedidos comerciales.

Reutiliza: balanzas y lecturas de la estación, taras del catálogo de envases, códigos de ave y densidad, catálogo de
productos de Compras T1 (si no responde, los productos de los pedidos de la jornada).

## Qué falta y depende del contrato

| Punto | Qué necesita la pantalla |
|---|---|
| Registro | Implementar `AdditionalOrderPort.register(borrador)` y entregar la referencia del pedido. La forma del tipo es de interfaz: se adapta al contrato, no define una RPC. |
| Cliente | Maestro de clientes con identificador estable. Hoy solo se ofrecen los clientes de los pedidos leídos en la jornada: la aplicación no puede listar el maestro (el servidor lo consulta únicamente para el teléfono). |
| Disponibilidad | Acreditar y reservar cada pesada contra una recepción, como en el exceso actual, pero sin asignación previa. |
| Ticket | Que las pesadas registradas entren al emisor de tickets existente, con su marca de pedido adicional. |
| Carga | Vincularlas al camión: cierre de carga, salida y hoja de despacho deben incluirlas. |
| Recuperación | Recibo idempotente y lectura del pedido tras recargar. |

## Caída automática de pedidos: cambios de interfaz

La lectura existente es `AutomaticVerifiedOrders`; no hace falta otro lector. Cambios necesarios:

1. Hoy está activa en asignación, despacho, grilla y compras, **no en Pesadas**.
2. Lee una vez por jornada, modo e intento; no vuelve a consultar sola. Falta un refresco periódico o el aviso que
   defina el contrato (hoy: «Actualizar consulta»).
3. `incorporate` agrega o reemplaza por pedido, pero no retira los anulados o que dejaron de ser elegibles.
4. Cada asignación conserva la copia del pedido con la que se creó: un cambio posterior no se refleja en ella. Falta
   marcar «el pedido cambió» y decidir qué se hace.
5. La verificación de límites se pide al guardar o confirmar; un pedido nuevo entra por el mismo camino.
6. Grilla, tablero de camiones y clientes del pedido adicional se actualizan solos al entrar el pedido.

## Pruebas

```powershell
node scripts/qa/f2AdditionalOrder.qa.mjs
```

Recorrido local: `DES_DEMO_ADDITIONAL=true` con `node scripts/qa/desEvalStack.qa.mjs --fun04d --serve`.

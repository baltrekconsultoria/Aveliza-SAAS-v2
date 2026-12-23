# AVZ-FUN-03 / FUN-06 · Instalación coordinada

Preparado el 23/12. **Nada de esto está instalado ni publicado.** Requiere una autorización agrupada.

## Qué incluye

- **FUN-03 (caída automática):** los pedidos aparecen al elegir la jornada, filtrados por la sede del usuario; cambios comerciales posteriores visibles; recuperación de sesiones históricas.
- **FUN-06 (pedido adicional desde Pesadas):** el pesador elige un cliente del maestro y registra pesadas; cada una se guarda, acredita y reserva; ticket, cierre, salida y ruta con el recorrido existente.

Hay dos paquetes web: `fun03` (solo FUN-03) e `integrado` (FUN-03 + FUN-06). Usan el mismo servidor.

## Antes de instalar (comprobado en solo lectura el 23/12)

- Presentes: sedes y zonas comerciales, lectura verificada de pedidos, cadena FUN-04D. Ausentes: todos los objetos nuevos.
- `f2_t2_duty_holders` no está instalado (la ventana de fechas del 16/12 nunca se aplicó). `160000` crea solo ese lector; no cambia ventanas ni concede pedidos.
- **No hay ninguna función de pesaje vigente** en `t2.operational_duties`. Sin ella, una cuenta consulta las jornadas de su sede pero no puede abrirlas para planificar ni pesar. Se registra con `scripts/ops/f2OperationalDuties.sql` (simulación por defecto, con vencimiento).
- `f2-customer-search` no está desplegada. Usa los secretos de SharePoint ya configurados y `SUPABASE_SERVICE_ROLE_KEY` (lo provee Supabase).

## Orden

1. SQL como `postgres`, cada archivo completo y en este orden:
   `20261223141000_f2_commercial_site_scope` → `20261223150000_f2_commercial_site_order_proof` → `20261223160000_f2_commercial_day_open` → `20261223170000_f2_additional_orders`.
2. Edge Functions (con verificación de JWT, como las actuales): `p07-verified-order-read`, `f2-order-limits`, `f2-delivery-zones-read`, `f2-customer-search` (nueva).
3. Funciones de pesaje de las cuentas que se indiquen: primero simulación, luego `-v apply=true`.
4. Web: publicar el paquete `integrado` (o `fun03`).

**Transición.** La web publicada sigue funcionando entre los pasos 1 y 3: el SQL solo agrega, y las funciones conservan las llamadas anteriores. La web nueva necesita los pasos 1 y 2 completos.

**Diferencia visible.** En la web nueva, un pedido cuya zona comercial esté vacía o no corresponda a la sede no se muestra como de la sede.

## Recuperación

1. Web: volver al despliegue vigente `dpl_Fs34YCXUhFg91msi4q7remJs1tTX`.
2. Funciones: volver a desplegar las de `0ed0b9d`; `f2-customer-search` puede quedar sin uso.
3. SQL: ejecutar los `.rollback.sql` en orden inverso. `170000` y `150000` se niegan a revertir si ya existen pedidos adicionales o verificaciones: en ese caso se conserva el SQL y solo se retiran web y funciones.

## FUN-06 en la evaluación alojada

Instalar el SQL no habilita pesadas adicionales: hace falta declarar la disponibilidad de una jornada y sede con `scripts/ops/f2AdditionalAvailability.sql` (simulación por defecto; usa una recepción sintética con saldo; rechaza el 03/12 y fechas pasadas). Sin eso el panel muestra «Disponibilidad pendiente» y no guarda nada.

## Pruebas locales (datos sintéticos)

```
node scripts/qa/desEvalStack.qa.mjs --fun03-scope
node scripts/qa/desEvalStack.qa.mjs --fun06
F2_WITH_FUN03=true node scripts/qa/desEvalStack.qa.mjs --fun04d
node scripts/qa/f2AdditionalOrder.qa.mjs
```

## Límites conocidos

- La búsqueda por nombre exige que `Title` esté indexado en el maestro de clientes (sin comprobar en SharePoint); si no, se busca por código.
- Una pesada adicional anulada queda en el historial y su línea pide motivo al cerrar la carga.
- La zona de despacho de un pedido fuera de la ventana antigua se consulta dentro de los 10 minutos posteriores a su verificación; después, «Actualizar consulta».
- La selección de jornada en sede no se ha recorrido en pantalla (probada por componentes y en base local).
- Pruebas que ya fallaban igual en la versión publicada (entornos PostgreSQL/navegador propios y `f2LiveWeighingLists`) no se corrigieron.

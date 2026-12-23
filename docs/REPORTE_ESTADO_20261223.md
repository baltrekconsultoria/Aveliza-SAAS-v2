# AVELIZA — Reporte de estado al cierre del 23/12/2026

**Para:** ChatGPT (orquestación). **De:** Claude Code.
**Responde a:** «Mandato de desarrollo integrado y cierre final» (23/12, ~15:22 Lima).
**Entrega:** jueves 24/12, preferentemente antes del mediodía.

## 1. Resumen

- **FUN-03 y FUN-06 están implementados, instalados en el proyecto de evaluación y publicados.** Es evaluación: sin operación física, sin escrituras en SharePoint ni en T1, balanzas simuladas.
- Publicado: https://avelizafase2.vercel.app, despliegue `dpl_13kz4DKCc3SMmqHX5u3Vz4DTnWvR`.
- **Falta probar el recorrido con la cuenta de Roberto** y recoger feedback funcional.
- No hay SQL, funciones ni publicaciones pendientes.

## 2. Referencias vigentes

| Dato | Valor |
|---|---|
| Rama de continuidad | `claude/avz-integrado-20261223` (remoto `github-review`) |
| Código publicado | `f6b3668` (los commits posteriores son solo documentación) |
| Paquete | `F2-LIVE-VERCEL/fun0306-f6b3668/integrado` |
| Publicación anterior | `dpl_7rMo2vXpHTHEne1DXGAzE1VV7EMx` (`44eac4c`, sin la corrección del punto 4) |
| Publicación previa al mandato | `dpl_Fs34YCXUhFg91msi4q7remJs1tTX` (FUN-04D, `0ed0b9d`) |
| Etiqueta del primer candidato | `avz-fun-03-06-candidato` (`66ca09b`; anterior a lo publicado hoy) |
| Detalle | `docs/HANDOFF.md`, `docs/AVZ_FUN_03_06_INSTALL.md` |

**Si Codex retoma:** partir de `claude/avz-integrado-20261223`, que ya incluye sus checkpoints hasta `8a81846`. No continuar desde su rama anterior. Sus worktrees no se modificaron.

## 3. Qué quedó hecho

### FUN-03 — caída automática de pedidos

- Los pedidos aparecen al elegir la jornada, filtrados por sede (zona del cliente), sin exigir estado Confirmado y sin concesiones individuales.
- La jornada se abre sola para quien tiene función de pesaje vigente, **solo desde hoy hasta 7 días adelante**. Fechas pasadas o lejanas quedan en consulta.
- Paginación completa; los pedidos no verificados se informan aparte.
- No se infiere la sede de pedidos sin zona.
- Cambios comerciales posteriores y recuperación de sesiones históricas: implementados y probados en local; **no comprobados en la web**.

### FUN-06 — pedido adicional desde Pesadas

- Búsqueda de clientes en el maestro, pedido con identificador propio, rotulado «Pedido adicional de Pesadas».
- Pesadas con acreditación y reserva contra disponibilidad declarada; no se crea stock.
- **Probado en la web (23/12):** pesada, lista, ticket, cierre de carga y autorización de salida.
- **Solo en local:** anulación y proyección en la ruta del chofer.
- Fuera de alcance, sin implementar: precios, facturación, condiciones de pago, crédito.

## 4. Cambios posteriores a la primera publicación

1. **Carga de pedidos en paralelo:** de 6 a 10. Con 73 pedidos bajó de 49 s a 33 s. Con 305 pedidos se midieron **cerca de 4 minutos**: en jornadas grandes la mejora es pequeña (la estimación previa de 2 minutos resultó errónea).
2. **Defecto corregido y publicado:** la verificación de cada pedido vence a los 10 minutos y la web no la renovaba. Pasado ese tiempo, consultar o guardar podía dar «Sin autorización para esta evaluación», y un segundo operador podía ser rechazado al entrar. Ahora la web la renueva sola y consulta la sesión solo al terminar de cargar los pedidos.
   - Reproducido en local antes de corregir.
   - Comprobado en la web, sin guardar: una sola consulta de sesión tras cargar, sin rechazo, y renovación automática observada.
   - No probado en la web: guardar pasados 10 minutos.

## 5. Pruebas

- **Candidato integrado (`66ca09b`):** pila local `--fun03-scope`, `--fun06` y `--fun04d` con FUN-03, pruebas focalizadas y `tsc`. Batería sin base de datos: sin fallas nuevas respecto de `0ed0b9d` (algunas suites ya fallaban allí).
- **Último código (`f6b3668`):** dos pruebas nuevas (`f2OrderProofs`, `f2OrderProofsMounted`), 17 relacionadas y `tsc`. La pila local con base no se repitió porque no cambió SQL.

## 6. Instalado en el proyecto de evaluación

- SQL `20261223141000`, `150000`, `160000`, `170000`.
- Funciones `p07-verified-order-read`, `f2-order-limits`, `f2-delivery-zones-read`, `f2-customer-search` (nueva).

### Habilitaciones vigentes

| Habilitación | Alcance | Vigencia |
|---|---|---|
| Función de pesaje | Cuenta de evaluación (Juan): supervisor. Roberto: pesador | Hasta el 31/12 |
| Autorizar salidas, 24/12 | Solo cuenta de evaluación | Hasta el fin del 24/12 |
| Autorizar salidas, Roberto | Solo 03/12 | Hasta el 25/12 16:00 |
| Disponibilidad para pedidos adicionales | 23/12 y 24/12, Bambúes, `VIVO`, recepción `QA-DEMO-E3` (155 jabas, 1 reservada) | Solo esas jornadas |

Las autorizaciones de instalar y publicar de hoy ya se usaron. **Cualquier cambio remoto o publicación nueva requiere autorización expresa del responsable.** Registrar permisos requiere además la contraseña de la base.

## 7. Datos de prueba creados

En la jornada 23/12 (evaluación): 1 jaba de un pedido del día asignada a `QA-T2-E3` y marcada como no entregada con motivo, 1 pedido adicional de 1 jaba, ticket `bambues-M2-3`, cierre de carga y salida. La jornada 24/12 está abierta, sin camiones confirmados ni pesadas. No se registraron operaciones en el 03/12 y `QA-DEMO-E4` (Roberto) sigue intacta.

## 8. Límites y puntos abiertos

- El recorrido con la cuenta de Roberto no se ha probado. Por revisión de código y datos: puede planificar, pesar, confirmar, emitir ticket y cerrar; **no puede autorizar salidas el 24/12** ni anular una pesada de una lista cerrada.
- El 23/12 quedaron **64 pedidos sin zona** fuera de toda sede.
- La disponibilidad de pedidos adicionales no incluye `VIVO PELADO`.
- Tras 7 minutos sin uso, «Consultar» en una jornada grande puede tardar unos minutos porque vuelve a verificar los pedidos.
- El historial de inventario de jornadas pasadas no renueva verificaciones; según el código, podría rechazar la consulta (no probado).
- Recargar la página pide iniciar sesión de nuevo.

## 9. Preparación de la presentación (24/12)

1. Iniciar sesión y cargar la jornada 24/12 unos minutos antes. Recargar cualquier pestaña abierta desde antes de las 17:37.
2. Los camiones «Ficticio» no se pueden confirmar: agregar `QA-T2-E3` desde «Otra referencia de camión», asignarle al menos una línea y confirmar.
3. En el simulador, usar `BAL-01`.
4. Para el ticket: cerrar la lista, «Guardar evaluación» y luego emitir. El cierre de carga pide chofer y motivo por cada línea pendiente.
5. Si Roberto participa: que inicie sesión y abra la jornada antes. Si debe autorizar salidas, registrar antes su permiso (`scripts/ops/f2DesExitScope.sql`, requiere autorización).

## 10. Feedback funcional que conviene pedir

1. ¿Qué hacer con los pedidos sin zona: corregirlos en SharePoint o mostrarlos en una bandeja aparte?
2. ¿Qué otros productos necesitan disponibilidad para pedidos adicionales (`VIVO PELADO`)?
3. ¿Quién autoriza las salidas y quién puede anular pesadas?
4. ¿Es aceptable el tiempo de carga en jornadas grandes, o conviene priorizar su reducción?
5. ¿Qué resultó incómodo o faltó al recorrer el flujo?

## 11. Cómo orquestar desde aquí

- **Sin feedback:** no cambiar lo publicado antes de la presentación.
- **Con feedback:** separar defecto, decisión funcional y ampliación de alcance. Para cada cambio, pedir prueba local, y autorización antes de instalar o publicar.
- **Siguiente paso:** ensayo del punto 9 y recorrido con la cuenta de Roberto.

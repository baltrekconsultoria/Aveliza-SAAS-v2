# AVZ-FUN-04D: compatibilidades QA sin plazo de diez minutos

**Instalado y publicado el 23/12/2026** (ver HANDOFF). Sustituye el paso 3 de `AVZ_PES_05_INSTALL.md` (script dentro de los diez minutos).

## Cómo funciona

1. La administración registra una vez las relaciones aprobadas en una tabla privada: titular, jornada, sede, pedido,
   línea, recepción, producto y categoría sintéticos, origen, identidad de la línea (unidad, producto, ave,
   proveedor), referencia de aprobación, vigencia y estado.
2. Cuando el operador guarda una asignación o confirma un camión, la aplicación ya pide al servidor que lea el
   pedido y acredite sus límites (`f2_eval_record_order_limits`). Al final de esa función el servidor compara cada
   línea leída con su aprobación y activa la compatibilidad, o la deja bloqueada con un motivo.
3. La pesada, la acreditación y el ticket se hacen desde la aplicación.

No hay disparador nuevo, ni funciones administrativas en el navegador, ni relaciones enviadas por el navegador.
Registrar o activar no crea disponibilidad, compromisos ni reservas.

| Situación al verificar | Estado |
|---|---|
| Coincide la identidad y la línea tiene jabas acreditadas | activa |
| Cambió unidad, producto o ave, o proveedor | bloqueada, con motivo |
| La línea ya no está o quedó sin cantidades | bloqueada, con motivo |
| Cambió solo la cantidad | sigue activa; mandan los límites y el saldo de la recepción |
| Venció la aprobación | bloqueada; no acredita |
| Revocada | definitiva; una nueva verificación no la reactiva |

La vigencia es, como máximo, la de la habilitación de la jornada. La verificación de línea conserva sus diez minutos.

## Instalación (requiere autorización y la conexión administrativa)

Requiere FUN-04 a FUN-04C instalados. Sin usuarios registrando operaciones. Desde `sql/`:

```powershell
node scripts/ops/f2DesInstall.mjs --fun04d --apply --host $env:PGHOST
psql -v ON_ERROR_STOP=1 -v "args=$(Get-Content -Raw <aprobaciones.json privado>)" -v apply=false -f scripts/ops/f2FunQaApprovals.sql
psql -v ON_ERROR_STOP=1 -v "args=$(Get-Content -Raw <aprobaciones.json privado>)" -v apply=true -f scripts/ops/f2FunQaApprovals.sql
```

Registrar antes de que el operador empiece. Si ya guardó, confirmar el camión pasados diez minutos vuelve a
verificar. Consultar estados o revocar: el mismo script con `"action":"status"` o `"action":"revoke"`.

La aplicación publicada (PES-05) ya hace las verificaciones y la acreditación: **el SQL basta para que el recorrido
no dependa de nosotros.** La publicación de este candidato añade únicamente el aviso previo a la pesada.

## Límites

- Las aprobaciones son para asignaciones **sin origen de ruta**. Si se vincula un origen, no acredita.
- Un cambio del pedido en SharePoint se detecta en la siguiente verificación (guardar o confirmar), no después.
- Una pesada sin acreditar bloquea el ticket de su cliente y el cierre. No pesar las líneas avisadas.
- No cambia la disponibilidad de la recepción.

## Recuperación

`20261223140000_f2_fun_qa_preapproved.rollback.sql` restaura las tres funciones anteriores y desactiva las
compatibilidades que salieron de aprobaciones. Conserva las aprobaciones, su estado, las reservas y el historial.
Ejecutarlo antes de revertir FUN-04 o FUN-04B.

## Pruebas

```powershell
node scripts/qa/desEvalStack.qa.mjs --fun04d
node scripts/qa/avzFun04d.qa.mjs
```

# Evidencia AVZ-DES-02B — procedencia, cierre, conciliación y ticket T2 (21/12/2026)

Datos ficticios. Generadores: `scripts/qa/f2TicketEvidence.mjs` y `scripts/qa/f2DepartureEvidence.mjs`. Contrato leído: `AVZ-PES-MAE-03-integracion.md` (worktree `Aveliza-AVZ-PES-01`, solo lectura).

| Imagen | Qué muestra |
| --- | --- |
| `des-02b-ticket-identificador.png` | Ticket con identificador provisional (sede pendiente) y con el identificador «del servidor» (simulado), categorías con su código original, referencias de origen y aves registradas / calculadas / sin procedencia. |
| `des-02b-conciliacion-cierre.png` | Estado por camión: identidad T2 o pendiente, chofer obligatorio para el cierre definitivo, asignado frente a cargado, saldo pendiente (no entregado), motivo obligatorio y simulación preparada con diferencias justificadas. |

## Procedencia corregida
- Placa y chofer: solo de los maestros T2 (vehículo `t2:<uuid>` elegido y chofer T2 seleccionado). Se eliminó todo respaldo desde la fila de abastecimiento T1; sin dato acreditado se escribe «placa T2 pendiente» / «chofer T2 pendiente».
- Categoría: se imprime el código original («Categoría 2»). No se interpreta como `VIVO n` hasta que exista una homologación verificada.
- Origen: «Ref. origen» (referencia de evaluación). No se presenta como lote acreditado.
- Aves: `registrada`, `calculada` («calc.») o `desconocida` («sin proc.», «?» sin dato). Hoy la pantalla de pesaje no persiste la procedencia, por lo que las aves existentes salen «sin proc.» hasta que el contrato la informe (`unitsSource`).

## Cierre definitivo y conciliación
- El chofer T2 solo es obligatorio al cerrar la carga (no en programación ni en la confirmación previa). La regla se activa con `VITE_F2_T2_MASTERS`; la lectura de choferes es un adaptador vacío (`useT2Drivers`) porque el contrato de Codex aún no expone la lectura de `f2_drivers`. La elección vive en pantalla; no se guarda ni cambia `loadClosures`.
- Una diferencia entre lo asignado y lo cargado exige un motivo escrito; con todas justificadas se puede preparar la autorización (simulación). Las diferencias no tienen que ser cero. Los saldos pendientes no se marcan como entregados y los pedidos comerciales no se modifican.
- La autorización real sigue deshabilitada.

## Ticket
Identificador compuesto sede · módulo · correlativo: se muestra el que entregue el contrato (`identifier`/`identifierOf`); sin él, «SEDE PEND.», `M1` y el correlativo provisional rotulado. El frontend no genera correlativos definitivos. Selección explícita de pesadas, protección contra duplicados, 76 mm e impresión individual intactos.

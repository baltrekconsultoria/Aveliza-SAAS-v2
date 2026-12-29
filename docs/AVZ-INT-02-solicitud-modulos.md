# AVZ-INT-02 · solicitud a Codex: lectura de módulos de despacho habilitados

**Atendida** en DES-02A.5 (`f2_eval_ticket_modules`) e integrada en AVZ-INT-03; se conserva como antecedente.

Propuesta de Claude para coordinar; **no es un contrato vigente**. El nombre y la firma los define Codex. La interfaz no llama a ninguna función hasta que exista.

## Necesidad

`f2_eval_emit_ticket` exige `p_module`, pero `des_ticket_modules` es privada. Hoy el operador escribe el código y el servidor responde `DES_TICKET_MODULE_UNAVAILABLE` si no está habilitado.

## Lo que necesita la pantalla

- Entrada: la jornada (`p_day date`), igual que `f2_eval_t2_drivers`.
- Salida sugerida: `[{ "moduleCode": "…" }]`, solo módulos activos de la sede efectiva del actor.
- Mismo control de actor, sede y jornada que la emisión. Sin permiso, rechazo y no lista vacía, para distinguirlo de «no hay módulos habilitados».
- Solo lectura: no habilita módulos ni reserva correlativos.

## Preparado en la interfaz

`src/f2Live/useTicketModules.ts` devuelve `null` (ingreso manual). Al entregar una lista, la pantalla muestra un selector; con lista vacía, la emisión queda deshabilitada.

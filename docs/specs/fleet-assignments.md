# Spec — Fleet assignments

Ver también: [../FLEET.md](../FLEET.md) (detalle) · [ADR 0006](../adr/0006-fleet-reactivation-new-row.md)

**Problem.** Vincular un Chofer con una Unidad y (opcionalmente) una Carreta, manteniendo historial completo de reasignaciones sin perder auditoría.

**Business requirements.** Ver [BUSINESS_RULES.md §Flota](../BUSINESS_RULES.md#flota). Un chofer tiene a lo sumo una asignación activa. Reactivar crea una fila nueva, nunca reabre la histórica.

**Non-functional requirements.** Ninguna especial.

**Roles.** administrator + t1_programmer. Sin acceso para buyer/driver.

**Acceptance criteria.**
- No se puede crear una segunda asignación activa para el mismo chofer/unidad/carreta (constraint de exclusión).
- Finalizar una asignación no la borra.
- Reactivar una asignación histórica crea una fila nueva con `reactivated_from_assignment_id` apuntando a la original.
- El "Transportista" mostrado en la asignación vigente es el de `fleet_units.carrier_id`, no el del chofer ni el de la carreta.

**Data model impact.** `driver_fleet_assignments`. RPC: `reactivate_driver_fleet_assignment`.

**Security / RLS impact.** SELECT/INSERT/UPDATE administrator + t1_programmer.

**Offline impact.** Ninguno.

**Migration impact.** Fundación en `20260730143114`/`20260813040445`; reactivación en `20260824180000_driver_fleet_assignment_reactivation.sql`.

**QA checklist.** Finalizar asignación → reactivarla → verificar 2 filas (histórica finalizada + nueva activa) y que el historial de la primera no cambió. Verificar Transportista mostrado con un chofer sin `carrier_id` propio pero con Unidad que sí lo tiene.

**Definition of Done.** Cumplido — funcionalidad en producción.

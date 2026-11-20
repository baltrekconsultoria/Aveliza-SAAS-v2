# DB-02-F | Facultades para revisar y habilitar devoluciones

> **DECISIÓN POSTERIOR CONFIRMADA (2026-11-20):** [Habilitación directa según evaluación](DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md). Auxiliar o Administrador autorizado **decide y habilita en una sola acción**, sin inspección/control independiente previo ni segunda firma. Esta confirmación reemplaza únicamente la duda histórica sobre evidencia previa obligatoria; el catálogo de condiciones y los detalles JWT/RLS siguen sin aprobar.

**Fecha:** 2026-11-20 (Perú).  
**Decisión confirmada por interlocutor del proyecto:** «De momento el auxiliar y el administrador pueden hacerlo».  
**Estatus:** **CONFIRMADO funcionalmente**: ambos pueden **revisar y habilitar** devoluciones para venta. Carácter provisional («de momento»), revisable mediante nueva decisión.  
**Base:** [Devoluciones inicialmente pendientes](DB02F_RETURN_PENDING_REVIEW_CONFIRMED_20261120.md), [contrato propuesto de disponibilidad](DB02F_CONDITIONS_RETURNS_AVAILABILITY_PROPOSAL.md) y [DB-02-E: responsables existentes](../db02e/DB02E_CLIENT_ANSWERS_20261120.md).

## Regla resultante

1. Toda devolución empieza en **«Pendiente de revisión»** y no es vendible automáticamente, aun cuando su producto y condición coincidan con existencias disponibles.
2. **Auxiliar o Administrador** podrán revisar y **habilitar expresamente** la disponibilidad comercial de una devolución. No se crea un nuevo valor en `public.app_role`: `administrator` ya existe y **Auxiliar es una función de negocio** que debe asociarse a una **cuenta existente** mediante un permiso controlado.
3. **Administrador gestiona los permisos** de usuarios existentes. Una persona autorizada debe contar con facultad vigente sobre la carga o ámbito correspondiente; **no basta declararse Auxiliar, enviar un rol por el navegador ni estar autenticado**. El rol `administrator` no confiere automáticamente facultades a cuentas o cargas fuera de su alcance hasta aprobar el modelo real de permisos.
4. El **Chofer** puede registrar movimientos/transferencias con facultad asignada, pero **no** queda autorizado por esta decisión para habilitar devoluciones. El perfil `qa_viewer`, usuarios inactivos y cuentas ajenas tampoco deben hacerlo.
5. Registrar la revisión debe conservar **responsable, fecha, motivo, resultado y referencia de la partida**. La habilitación comercial no modifica jabas/aves, condición/procedencia, pesada, merma, inventario físico o salida del camión.
6. La habilitación **no equivale a autorización de segunda salida**; esta continúa siendo del Auxiliar, con certificación física del cliente y conciliación de saldo registradas aparte.
7. La decisión dice «revisar y habilitar». **No define expresamente** el responsable final de una decisión de **restricción** ni el catálogo sanitario/comercial. Por prudencia técnica, puede proponerse la misma facultad para restringir, **pero debe validarse** y no marcarse como confirmado.
8. La autorización es funcional, no un permiso para ejecutar migraciones o abrir RLS en Supabase real.

## Matriz de facultades funcionales

| Actor funcional | Revisar/habilitar devolución | Registrar transferencias | Autorizar segunda salida |
|---|---|---|---|
| **Auxiliar** | **Confirmado** (con facultad asignada) | Confirmado si se habilita | **Confirmado** |
| **Administrador** | **Confirmado** (con facultad asignada) | Solo si el Administrador tiene permiso de esa acción; no inferido | No inferir de la facultad de habilitación; el contrato previo atribuye la salida al Auxiliar |
| **Chofer** | **No autorizado por esta decisión** | Confirmado si se habilita | No |
| **Otros perfiles** | No hay habilitación autorizada | Según contrato previo específico | No inferir |

**Identidad Auxiliar:** no existe nuevo valor de rol y no se requiere crear uno. La correspondencia con cuenta `profiles`, forma de conceder/revocar permiso y alcance exacto son aún **P06 pendiente técnico**, no asumir que todos los `administrator` pueden autorizar sin asignación.

## Criterios de aceptación para pruebas

- **F-08**: devolución nueva permanece pendiente, con jabas y aves físicas conservadas.
- **F-09**: actor simulado con capacidad **AUXILIAR** y permiso específico de revisión/habilitación sobre la carga habilita con motivo; aparece evento auditable y no cambia existencias físicas.
- **F-10**: actor simulado con capacidad **ADMINISTRADOR** y permiso específico de revisión/habilitación sobre la carga logra lo mismo.
- **F-11**: Chofer, `qa_viewer`, actor sin permiso, cuenta inactiva o permiso de otra carga no habilitan, incluso si operan otras funciones.
- **F-12**: reintento idéntico se reconoce; una nueva habilitación sin versión vigente se rechaza.
- **F-13**: no se produce segundo movimiento, pesada, venta automática ni aprobación de salida por la habilitación.

Los tipos `AUXILIAR`/`ADMINISTRADOR` del **simulador QA** son etiquetas de facultad funcional inventadas para probar esta decisión, **no roles `public.app_role` ni identidades seguras**. Para producción se requerirá autorización a partir de la sesión validada por servidor, usuario activo, asignación por acción y ámbito, auditoría y RLS/función de transacción revisada.

## Pendientes que la respuesta NO cierra

- **P01:** catálogo real de condiciones/estados comerciales, cuándo restringir, manejo de kg/merma, jabas vacías, aves sueltas y mortandad.
- **P02:** quién registra digitalmente el certificado de camión vacío realizado físicamente por el cliente.
- **P06:** vínculo del Auxiliar con cuenta/permiso existente, fuente de autoridad, vigencia y revocación; pruebas con JWT en staging aislado autorizado.
- **P07/P08:** staging Supabase, costo y responsable; sin autorización específica para crear recursos.

**Resultado:** decisión de facultades confirmada y documentada; **NO-GO** para migración o producción hasta completar gates aplicables.

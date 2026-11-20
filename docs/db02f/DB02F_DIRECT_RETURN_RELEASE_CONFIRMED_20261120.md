# DB-02-F | Habilitación directa de devoluciones por evaluación del Auxiliar o Administrador

**Fecha:** 2026-11-20 (Perú).  
**Fuente:** confirmación explícita del interlocutor del proyecto: «Sí ambos pueden el Auxiliar y el Administrador pueden habilitar una devolución directamente según su evaluación».  
**Estado:** **REGLA FUNCIONAL CONFIRMADA**, complemento de [responsables autorizados](DB02F_RETURN_REVIEW_AUTHORITIES_CONFIRMED_20261120.md) y [retornos inicialmente pendientes](DB02F_RETURN_PENDING_REVIEW_CONFIRMED_20261120.md).

## Decisión exacta

1. Toda devolución entra **«Pendiente de revisión»**, con jabas y aves físicas por producto, condición y procedencia conservadas.
2. El **Auxiliar o el Administrador**, con la facultad correspondiente, **puede evaluar y habilitar directamente** esa devolución para venta.
3. **No se requiere una etapa independiente de inspección, control, segunda aprobación, autorización cruzada o constancia adicional obligatoria antes de habilitarla.** La evaluación del responsable ocurre como parte de la misma acción de habilitación.
4. Para trazabilidad de la acción, se propone registrar en ese acto **cuenta responsable, fecha/hora, referencia de partida y decisión**, con una nota o motivo breve. Esto es una **propuesta de auditoría**, no una exigencia funcional adicional de inspección o segunda firma.
5. La habilitación comercial no crea ni altera **movimientos físicos, cantidades de jabas/aves, peso, merma, liquidación, certificación de camión vacío o autorización de segunda salida**.
6. El **Chofer** no obtiene por esta decisión la facultad de habilitar comercialmente devoluciones, aunque pueda registrar transferencias cuando tenga permiso.
7. No se crea el rol `auxiliar` en `public.app_role`: la función Auxiliar se asociará a una cuenta existente y una facultad por acción/ámbito. **No basta que el cliente envíe un `actorId`, un rol editable o un permiso ficticio desde el navegador**.
8. El alcance funcional de esta respuesta es **habilitar**; no define criterios para **restringir posteriormente**, reglas sanitarias ni el catálogo de condiciones.

## Flujo funcional mínimo aprobado

```text
Registrar devolución (PENDIENTE DE REVISIÓN)
     ↓
Auxiliar o Administrador facultado evalúa la partida
     ↓
En la misma operación: "Habilitar para venta"
     ↓
Se registra decisión auditada y queda COMERCIALMENTE DISPONIBLE
```

**Sin:** cola de aprobación adicional, formulario de inspección separado, doble firma o pesada inventada.

**Aclaración:** «Habilitar directamente» no implica habilitar automáticamente: debe haber **una acción explícita del Auxiliar o Administrador**. La disponibilidad comercial no prueba el saldo físico en cero.

## Casos de prueba aislada

| ID | Caso | Resultado esperado |
|---|---|---|
| F-14 | Auxiliar facultado evalúa y pulsa habilitar, **sin registro previo de inspección** | Una transición explícita a disponible; actor/motivo/decisión auditados; jabas/aves intactas |
| F-15 | Administrador facultado realiza la misma acción directa | Igual resultado, sin segundo aprobador |
| F-16 | Chofer, `qa_viewer` o cuenta sin facultad intenta habilitar | Rechazo, sin mutación |
| F-17 | Devolución recibida sin intervención | Sigue pendiente y no vendible |
| F-18 | Reintento idéntico de habilitación | Mismo resultado, sin doble evento |

Estos casos **solo pueden demostrarse en QA ficticia**; no constituyen autenticación, RLS, servicio o despliegue real.

## Lo todavía pendiente

- **P01:** catálogo real de condiciones, estados de restricción, manejo kg/merma y cantidades excepcionales (jabas vacías, aves sueltas, mortandad).
- **P02:** quién registra digitalmente que el cliente certificó físicamente camión vacío.
- **P06:** relación Auxiliar/cuenta existente, asignación y revocación de facultades, identidad de servidor y pruebas RLS/JWT en staging.
- **P07/P08:** decisión formal de staging separado, costo y propiedad.

**Estado de liberación:** P01 y P06 continúan **OPEN** y `NO-GO` para migración/productivo. No se autoriza crear nuevas capacidades productivas ni modificar Supabase del cliente.

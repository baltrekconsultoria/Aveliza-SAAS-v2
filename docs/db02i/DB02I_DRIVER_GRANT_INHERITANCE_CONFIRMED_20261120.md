# DB-02-I | P06 — Herencia automática de permisos del Chofer entre cargas consecutivas

**Fecha:** 2026-11-20 (Perú).  
**Origen:** confirmación explícita del interlocutor: «Cuando un Chofer tenga acceso a C-001 y posteriormente se genere C-002, se debe asignarle automáticamente los mismos permisos para la nueva carga».  
**Estado:** **REGLA FUNCIONAL CONFIRMADA**. Diseño de seguridad propuesto y pruebas sintéticas; **NO implementado en Supabase productivo**.

## 1. Decisión funcional, sin volver a consultarla

Cuando el sistema genera **C-002 como siguiente carga del mismo camión**, el **Chofer que tenía permisos en C-001** debe recibir **automáticamente las mismas facultades operativas vigentes** para C-002. **No necesita que el Administrador repita la asignación manual** en cada nueva carga.

**Conservar:** C-001 y C-002 tienen **identificadores distintos**; cada permiso nuevo conserva su propio alcance `id_carga`; ninguna operación salta controles por la existencia de un permiso. El hecho de copiar derechos del Chofer no aprueba la nueva salida, la cual requiere **Auxiliar facultado**, retorno de C-001, transferencia/recolocación completa a destino único, saldo conciliado en **jabas + aves** y certificación física del cliente.

**Permisos de Chofer elegibles hoy:**
- `transfer.record`: registra movimiento T2→T2 o las transferencias que corresponda por carga.
- `empty.record`: registra digitalmente que el cliente certificó físicamente camión vacío.

Solo estas **dos capacidades de Chofer** están definidas en el prototipo P06 actual. Si se agrega otra capacidad del Chofer en el futuro, hay que marcar expresamente si se transmite a sucesoras; **no** copiar comodines, roles ni autorizaciones administrativas por defecto.

**NO heredar automáticamente** funciones de terceros, `return.release`, `departure.approve`, `permissions.manage`, permisos de otras cargas/otros camiones ni facultades propias del Auxiliar o Administrador.

## 2. Salvaguardas técnicas propuestas — no reinterpretar la decisión del cliente

Para implementar la herencia sin crear una vulnerabilidad, el servidor debería:

1. Detectar una **creación real de C-002** con `previous_load_id = C-001`, asociada al **mismo `fleet_unit_id`** y en el flujo autorizado de segundo viaje; verificar la relación con tablas de servidor, no con datos del navegador.
2. Identificar al **Chofer que conserva una asignación válida a la unidad y/o nueva carga** en el momento del evento. Si hubo sustitución de Chofer, no transferir los permisos al antiguo por simple coincidencia con C-001. Esta verificación de asignación/estado es **salvaguarda propuesta**, pendiente de revisión TI.
3. Copiar **solamente** facultades vigentes y no revocadas sobre C-001 que correspondan a Chofer; respetar la fecha de caducidad original, **sin ampliarla**, y no copiar grant inactivo o expirado.
4. Registrar permisos de C-002 con **referencia al permiso original**, carga anterior, identificador de evento de creación y marca de **asignación automática**; conservar trazabilidad y permitir revocación por Administrador.
5. Ejecutar alta de C-002 + asignaciones en **una misma transacción confiable**, con idempotencia y unicidad por `usuario + acción + carga`, para evitar duplicación por reintentos o dos sesiones.
6. Volver a comprobar cuenta activa, facultad asignada y permiso vigente en cada operación sensible. Un Chofer con certificado digital o traslado **no** obtiene autorización de salida.
7. La revocación de un permiso **específico** sobre C-002 debe bloquear ese acceso a C-002. La revocación global de todos los permisos de un Chofer y cómo afecta a copias heredadas **continúa pendiente de diseño TI**; no suponer cascadas ni regeneraciones automáticas de grants revocados.

**Regla operativa:** el Administrador configura los permisos iniciales. El cambio C-001→C-002 del mismo vehículo los **propaga automáticamente** al Chofer, sujeto a los controles de seguridad. El Administrador puede ajustar o revocar después.

## 3. Ejemplo ficticio

| Cuenta | Carga | Transferir | Registrar camión vacío | Aprobar salida |
|---|---|---|---|---|
| Chofer A, antes | C-001 | Sí | Sí | No |
| Chofer A, después de crear C-002 | **C-002** | **Sí, heredado** | **Sí, heredado** | **No** |
| Chofer B, asignado a otra unidad | C-002 | No | No | No |
| Auxiliar | C-002 | Según permiso propio | Según permiso propio | Según permiso propio, nunca heredado del Chofer |

El permiso heredado no significa que C-001 desaparezca del historial ni que C-002 pueda salir de inmediato.

## 4. Pruebas sintéticas DB02-I, no seguridad real

La lógica de QA se incorporó en [`permissions-qa.cjs`](../../tools/db02h/permissions-qa.cjs), con casos de regresión en [`permissions-qa.test.cjs`](../../tools/db02h/permissions-qa.test.cjs). Las referencias de carga/vehículo/asignación que usa el simulador son **hechos ficticios suministrados por el propio test**, no JWT ni validación RLS.

| Caso | Resultado esperado |
|---|---|
| I-01 | Al crearse C-002 del mismo camión, Chofer vigente hereda `transfer.record` y `empty.record` desde C-001 |
| I-02 | Herencia automática no requiere que Administrador haga una nueva asignación manual |
| I-03 | Si C-002 no es sucesora legítima o pertenece a otro camión, rechazar |
| I-04 | Chofer diferente/no asignado/inactivo no recibe permisos |
| I-05 | Permiso de origen revocado o expirado antes de crear C-002 no se copia |
| I-06 | La caducidad heredada no se renueva por crear otra carga |
| I-07 | Reintentos no duplican permisos ni auditorías |
| I-08 | Revocar el permiso de C-002 bloquea C-002; no reescribe historial de C-001 |
| I-09 | Habilitar devoluciones, aprobar salida o administrar permisos no se heredan del Chofer |

## 5. Impacto sobre P06 y fases siguientes

**Se cierra la decisión funcional «¿heredar permisos de Chofer de C-001 a C-002?» = SÍ, automáticamente.** Esta regla sustituye la propuesta anterior DB02-H que exigía asignarlos manualmente a cada carga.

**P06 permanece OPEN para implementación** por validación de cuenta del Auxiliar, fuente de permisos real, bootstrap de gestores, vínculo correcto de chofer a unidad/carga, alcance de revocación global, código/DDL revisado, autenticación/seguridad RLS/JWT en staging independiente. **No** implica permiso para crear proyectos con costo, aplicar migraciones o modificar Supabase productivo.

**NO-GO** para operaciones productivas o staging no aprobado. La QA en memoria no sustituye pruebas con concurrencia ni de seguridad real.

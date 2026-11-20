# DB-02-H | P06 — Administración de permisos Almacén T2 (contrato propuesto)

> **DECISIÓN POSTERIOR DB-02-I (2026-11-20):** [Herencia automática de permisos del Chofer C-001→C-002](../db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md) confirmada para cargas consecutivas del mismo camión, con facultades vigentes y Chofer asignado. Esta decisión **reemplaza la prohibición histórica de herencia del prototipo DB-02-H**; no concede salida ni roles nuevos. P06 sigue OPEN por autenticación, TI y staging.

**Fecha:** 2026-11-20 (Perú).  
**Estado:** **DISEÑO TÉCNICO PROPUESTO + QA FICTICIA**, NO permisos productivos ni cierre de P06.  
**Base funcional ya aprobada:** [responsables de devoluciones DB02F](../db02f/DB02F_RETURN_REVIEW_AUTHORITIES_CONFIRMED_20261120.md), [habilitación directa DB02F](../db02f/DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md), [registro del camión vacío DB02G](../db02g/DB02G_P02_RECORDER_CONFIRMED_20261120.md), [P01/P02/P06 DB02E](../db02e/DB02E_CLIENT_ANSWERS_20261120.md), [NO-GO DB02D](../db02d/DB02D_RELEASE_GATES.md).

## 1. Punto de partida verificado (solo metadatos, sin información personal)

En Supabase del proyecto existe `public.profiles(id uuid, role app_role, is_active boolean)`. `public.drivers(profile_id)` vincula al conductor opcionalmente con el perfil; `public.driver_fleet_assignments(driver_id, fleet_unit_id, start_date, end_date)` relaciona conductor/unidad por período. **No deducir asignación a un `id_carga` T2** de ese vínculo: una unidad puede tener más de una carga/salida; C-001 ≠ C-002. No existe aún esquema `t2`/ `t2_qa` en la base operativa según consulta de solo lectura. Solo cinco valores existentes de `app_role`:

```text
administrator | buyer | t1_programmer | driver | qa_viewer
```

No crear `auxiliar`, `supervisor_t2` ni otra etiqueta dentro de `public.app_role`. «Auxiliar» es una **función operativa** que se adjudicará expresamente a una cuenta actual con facultades T2; **aún no se acordó cuál de los cinco roles técnicos contendrá a esas cuentas**. El prototipo no inventa ni publica identidades reales.

## 2. Matriz de operaciones autorizadas por negocio

| Facultad propuesta (clave técnica QA) | Quién puede ejecutarla funcionalmente | Regla de autorización | Qué NO concede |
|---|---|---|---|
| `transfer.record` | Auxiliar **o** Chofer | Permiso vigente sobre **carga origen C-001**; validar destino aparte | No salida, no liberar devolución |
| `empty.record` | Auxiliar **o** Chofer | Permiso sobre **carga retornada C-001**; el cliente es certificador físico | No autorizar C-002 ni declarar saldos conciliados |
| `return.release` | Auxiliar **o** Administrador | Permiso sobre partida/carga; evaluación y habilitación **en una sola acción** | No pesada, no modificar jabas/aves, no salida |
| `departure.approve` | **Auxiliar** | Permiso sobre **nueva carga C-002** y gates de saldo/certificado/retorno | No despacho físico automático |
| `permissions.manage` | **Administrador existente** | Gestión de permisos de T2, condicionada a cuenta activa y ámbito administrado por TI | No permiso operacional implícito |

**No se autorizan todavía** `correction.approve`, `day.close`, `weighing.record`, `merma.write` ni cualquier otra acción nueva. La matriz se amplía únicamente con contrato funcional posterior. Un Administrador que gestiona facultades **no adquiere automáticamente** `departure.approve` ni `transfer.record`; un Chofer que captura `empty.record` **no** obtiene `return.release`.

## 3. Propuesta de autorización de mínimos privilegios

**Distinguir tres conceptos, sin introducir un nuevo rol técnico:**

- **Rol de aplicación:** `profiles.role`, uno de los cinco existentes. Sirve para menús, acceso general y verificar `administrator`, no para conferir todas las operaciones T2.
- **Función operativa asignada:** Auxiliar/Chofer/Administrador, como **atribución funcional auditada a una cuenta** en una estructura privada T2 (diseño exacto **pendiente con TI**). Esto no altera `public.app_role`. En el simulador son etiquetas ficticias y no autoridad JWT.
- **Facultad explícita:** relación `cuenta + acción + id_carga + vigencia + concedente + revocación`. El **Administrador** la asigna o retira desde un panel; no existen comodines `*` ni permisos globales por defecto. La aprobación de salida C-002 usa C-002, aunque la certificación de vacío se registre sobre C-001.

**Propuesta de estructura lógica, NO SQL migrable:**

```text
t2_operational_duties( profile_id, duty, assigned_by, assigned_at, revoked_at )  // PT, no app_role
t2_action_grants( grant_id, profile_id, action_code, load_id, valid_from,
                  valid_until?, granted_by, reason, revoked_at?, revoked_by? )
t2_permission_audit( event_id, grant_id, change, actor_id, occurred_at,
                     reason, request_key )
```

No publicar correos, nombres ni UUID de clientes/operadores en documentación/QA. La relación cuenta-vigencia-carga debe resolverse en la base segura, no por un parámetro `actorId` editable.

**Alta:** Administrador autorizado busca cuenta existente activa, selecciona acción y carga, confirma y se audita; se rechaza asignar `departure.approve` a quien NO está aprobado como Auxiliar. **Excepción funcional confirmada:** al crear C-002 sucesora del mismo camión, copiar automáticamente al Chofer asignado las facultades de Chofer vigentes de C-001 con trazabilidad y sin ampliar vencimiento. No copiar facultades de Auxiliar/Administrador ni permisos a cargas ajenas.

**Revocación:** Administrador autorizado revoca la facultad; deja historial auditable, no borra el evento previo. Las **nuevas** acciones ya deben fallar inmediatamente al consultar permisos vigentes en servidor (no asumir que `auth.jwt()` se refresca al instante).

**Cambio de carga:** **Confirmado en DB-02-I**: al generar C-002 del mismo camión, se emiten automáticamente permisos equivalentes de Chofer desde C-001 sobre el **nuevo id_carga**, sin nueva concesión manual del Administrador. Se verifica asignación vigente del Chofer, misma unidad y permiso no revocado/expirado. No se heredan permisos de Auxiliar/Administrador. La revocación global en cargas descendientes y cambios excepcionales siguen pendientes de TI.

**Frontend propuesto:** sección dentro del panel actual de Administración → **Permisos Almacén T2**; filtros cuenta/carga/facultad, tabla de asignaciones vigentes, botón Conceder/Revocar y consulta de historial. No implementar pantalla todavía ni inventar UI sobre un backend sin Auth/RLS.

## 4. Seguridad de implementación futura, NO activada

La sesión verificada por el servidor suministrará identidad de actor (`auth.uid()`). El servidor deberá consultar `profiles.is_active`, función operativa asignada, facultad vigente y `load_id` real de la operación; para un Chofer también comprobar el vínculo legítimo de conductor/carga. **Nunca confiar en** `user_metadata`, `actor_id`, `app_role` o `load_id` enviados por navegador sin validación cruzada, ni en `TO authenticated` sin predicado.

- Preferir esquema T2 privado fuera de Data API; RLS `ENABLE + FORCE` y sin `GRANT` hasta revisar superficie exacta.
- En funciones, `SECURITY INVOKER` por defecto, sin RPC privilegiadas en `public`; si una operación administrativa exige privilegio elevado, diseñar función **privada** mínimamente expuesta con revisión de TI, sin atajo que anule RLS y sin confiar en parámetros de actor.
- Para revocación inmediata: autoridad consultada en almacenamiento confiable en cada transacción sensible, sin depender exclusivamente de permisos embebidos en JWT.
- Admin debe tener permiso de **administrar**; **bootstrap de gestores T2** controlado por TI/owner, sin permitir que una cuenta se autoeleve desde el navegador. Este procedimiento es **propuesta técnica**, no firmado.
- Conservar logs inmutables de concesión/revocación y de acciones críticas; política de retención pendiente P13.
- **Prueba en staging real pendiente:** tokens JWT de cuentas QA, RLS, acceso por cargas propias/ajenas, gestor activo/inactivo, revocaciones, carrera de operaciones frente a revocación y grants. Ningún SQL QA está listo para producción.

Referencias de arquitectura actuales: [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), [Seguridad de Data API](https://supabase.com/docs/guides/api/securing-your-api). Verificación del changelog Supabase 2026-11-20: CLI v3 cambió defaults de objetivo local (2026-11-04) y merges de rama requieren permisos productivos (2026-11-16), por lo que **no ejecutar CLI ni merge** sin aprobación de staging.

## 5. Ensayo aislado propuesto DB-02-H

Los archivos `tools/db02h/permissions-qa.cjs` y `tools/db02h/permissions-qa.test.cjs` implementan una **simulación enteramente en memoria** con perfiles/cargas ficticios:

- Administrador habilitado y activo concede y revoca facultad a actor sobre carga concreta.
- No se puede asignar acción de Auxiliar a un Chofer sin función Auxiliar aprobada.
- Chofer o Auxiliar con `transfer.record` y `empty.record` pueden operar solo su carga; un permiso no sustituye al otro.
- Auxiliar con `departure.approve` sobre C-002 puede autorizar salida **solo como permiso**; still needs business gates independent (returns/ledger/client certificate).
- Auxiliar o Administrador con `return.release` puede habilitar devoluciones; Chofer o `qa_viewer` no.
- **Confirmación posterior DB-02-I:** los grants vigentes del **Chofer** sobre C-001 **SÍ se heredan automáticamente** a C-002 sucesora del mismo camión; ninguna otra facultad se hereda por defecto. Ver [decisión DB02-I](../db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md).
- Inhabilitar cuenta, revocar grant o vencerse plazo bloquea nuevas acciones; se preserva historial.
- Reintentos idénticos de concesión/revocación no duplican eventos; un mismo request key con payload cambiado falla.
- Ni `administrator` por rol ni `driver` por rol autorizan operaciones automáticamente.
- Ninguna simulación almacena ni permite una contraseña, clave API, email real o token de Supabase.

**Esto prueba solo lógica de contrato, no protección real contra spoofing ni revocación multi-sesión en PostgreSQL.**

## 6. Decisiones para cerrar P06 antes de migraciones

1. **TI/funcional:** identificar la equivalencia exacta de **Auxiliar** a **cuentas existentes**, sin cambiar `app_role`. No subir nombres/IDs personales a GitHub; aprobación privada fuera del repo.
2. **TI/owner:** quiénes son los **Administradores gestores T2** autorizados a otorgar/revocar; decidir bootstrap, posibilidad de autoasignación y alcance de cargas, dejando evidencia formal.
3. **TI/funcional:** la **herencia automática del Chofer C-001→C-002 quedó confirmada**; validar misma unidad, asignación vigente, cambio de Chofer, vigencia original, idempotencia y revocación global. Otras cargas/permisos no se heredan por defecto.
4. **TI:** aprobar catálogo de acciones, estructura segura y auditoría, incluyendo correcciones futuras no cubiertas.
5. **TI/Data:** aprobar y crear staging aislado (P07/P08), después JWT real/RLS/403/denegaciones y revocación (P10), sin migrar producción.

**Gates P02/P06/P07/P10 siguen ABIERTOS; NO-GO para crear staging o migraciones sin aprobaciones expresas.** `development`, Supabase operativo y despliegue de Aveliza permanecen sin cambios.

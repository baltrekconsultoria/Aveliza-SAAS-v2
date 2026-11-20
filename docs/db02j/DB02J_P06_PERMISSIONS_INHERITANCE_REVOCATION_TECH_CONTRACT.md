# DB-02-J | P06 — Contrato técnico de concesión, herencia y revocación de permisos T2

**Fecha:** 2026-11-20 (Perú).  
**Destinatario:** TI/Data/Seguridad + referente funcional Aveliza.  
**Estado:** **CONTRATO PROPUESTO PARA REVISIÓN Y FIRMA TI**. No es DDL aprobado, no es autorización de costo ni prueba JWT/RLS completada.  
**Base confirmada:** [DB02-I: Chofer hereda automáticamente C-001→C-002](../db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md); [DB02-H: administración](../db02h/DB02H_T2_PERMISSIONS_ADMIN_CONTRACT.md); [DB02-G: certificación de vacío](../db02g/DB02G_P02_RECORDER_CONFIRMED_20261120.md); [DB02-F: devoluciones](../db02f/DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md); [DB02-D: gates](../db02d/DB02D_RELEASE_GATES.md). Cualquier discrepancia con DB02-H («no heredar») queda **sustituida por DB02-I** exclusivamente para facultades del Chofer.

## A. Regla funcional ya confirmada

1. **Cinco roles actuales únicamente:** `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`. No insertar `auxiliar` en el enum `public.app_role`. La función *Auxiliar* se asignará a una cuenta actual por canal seguro todavía pendiente de designación.
2. El **Administrador** gestiona concesiones/revocaciones T2, condicionado a habilitación de gestor por TI; no recibe todos los permisos operativos por tener rol técnico `administrator`.
3. `transfer.record` y `empty.record`: **Auxiliar o Chofer** habilitado y autorizado sobre la carga. Certificador físico del camión vacío: **cliente**; registrador digital: Auxiliar o Chofer; aprobación de la segunda salida: **Auxiliar**.
4. `return.release`: **Auxiliar o Administrador** habilitado decide directamente según evaluación, sin doble firma, manteniendo auditoría. Toda devolución inicia *Pendiente de revisión*.
5. `departure.approve`: solo **Auxiliar** habilitado, sobre la nueva carga C-002 y después de los controles operativos de retorno, destino único, cantidad de jabas y aves conciliadas y certificado físico.
6. **Herencia automática:** al crearse C-002 como sucesora legítima de C-001 del **mismo camión**, el Chofer asignado recibe sin interacción del Administrador las **facultades operativas vigentes** que tenía para C-001. No copiar permisos de Auxiliar/Administrador, aprobaciones, roles ni comodines. La herencia no permite una nueva salida por sí sola.

Estas reglas son hechos del contrato funcional. Las condiciones de seguridad y revocación más específicas de las siguientes secciones son **propuestas técnicas para TI**, no una nueva decisión del cliente.

## B. Modelo de autorización propuesto

Tres capas independientes:

| Capa | Fuente confiable existente / candidata | Regla |
|---|---|---|
| Identidad | `auth.uid()`, `public.profiles(id, role, is_active)` | Cuenta real, activa y token válido, identidad NUNCA suministrada por parámetro libre |
| Función operativa | `t2.operational_duties` **propuesta** | Vincula perfil activo con AUXILIAR/CHOFER/ADMINISTRADOR sin nuevos `app_role`; bootstrap solo TI/gestores autorizados |
| Permiso por carga/acción | `t2.action_grants` **propuesta** | `subject_profile_id + action_code + load_id + vigencia + revocación`, sin permiso predeterminado o global |

El vínculo `public.drivers(profile_id)` y `public.driver_fleet_assignments(driver_id, fleet_unit_id, start_date, end_date)` **sí existe**. En producción una asignación a la unidad NO demuestra por sí sola que el Chofer corresponda a C-002; verificar también al crear la carga `t2.loads.previous_load_id`, `fleet_unit_id` y la asignación de conductor aprobada. Con varias asignaciones activas/conflictivas, **denegar herencia y abrir alerta** hasta aclarar cuál Chofer opera el viaje.

### B1. Entidades candidatas (NO migración ejecutable)

```text
t2.operational_duties (
 profile_id uuid, duty_code text, valid_from timestamptz,
 valid_until timestamptz?, revoked_at timestamptz?,
 assigned_by uuid, assignment_reason text
)

t2.action_grants (
 grant_id uuid PK, profile_id uuid, action_code text,
 load_id uuid, granted_at timestamptz, expires_at timestamptz?,
 grant_mode text ('MANUAL' | 'INHERITED'),
 inherited_from_grant_id uuid?, inherited_from_load_id uuid?,
 granted_by uuid?, revoked_at timestamptz?, revoked_by uuid?,
 revocation_reason text?,
 creation_request_key uuid
)

t2.permission_audit_events (
 event_id uuid PK, event_type text, grant_id uuid,
 actor_profile_id uuid?, source_load_id uuid?, target_load_id uuid?,
 request_key uuid, timestamp_utc timestamptz, reason text,
 before_json jsonb?, after_json jsonb?
)

t2.permission_operations (
 operation_key uuid PK, operation_type text,
 payload_hash text, result_json jsonb, committed_at timestamptz
)
```

**Invariantes de BD para revisar:** FKs a perfiles y cargas, lista cerrada de acciones, `expires_at > granted_at` cuando exista, no autoconceder, índice único parcial `(profile_id,action_code,load_id) WHERE revoked_at IS NULL` más control de expiración/reemplazo; `inherited_from_grant_id` trazable y no circular, prohibir grant `INHERITED` sin source. Colisiones de asignaciones entre cargas o sucesoras, caducidad y reemisión requieren política consistente. No guardar secretos ni copia de datos reales en auditoría.

**Atención:** un índice `WHERE revoked_at IS NULL` por sí solo **bloquea un grant nuevo tras caducidad si el anterior expiró pero no fue marcado revocado**. Diseñar flujo transaccional que cierre/sustituya grants caducados antes de reemitir, o usar estado/fila estable y eventos inmutables separados. Acordar con TI antes de programar DDL.

### B2. Contrato de operaciones candidatas

```text
POST /t2/permissions/grant
  action, subject_id, load_id, expiry?, reason, request_key
  actor := AUTH SERVER (NOT a caller-supplied actor_id)

POST /t2/permissions/revoke
  grant_id, mode ('LOAD_ONLY' | 'SUBTREE'), reason, request_key
  actor := AUTH SERVER

POST /t2/loads/create-next
  previous_load_id, idempotency_key, ...business input
  SERVER: validate prior return, empty certificate, balance, unique destination,
          same vehicle, approved driver assignment
  TRANSACTION: create C-002 + inherit active Chofer permissions

GET /t2/permissions?load_id=...
  SERVER FILTER: allowed manager or own authorized actions, no other loads
```

**Son interfaces propuestas**, no rutas existentes ni autorización a desarrollar Edge Functions. El uso de funciones SQL, servidor de aplicación o Edge Functions se resuelve con TI. Asegurar que la URL no se pueda invocar como RPC privilegiada abierta.

## C. Asignación y herencia automática — atomicidad

**Precondiciones antes de C-002:** retorno verificado de C-001, remanente completo a un único destino, comprobación cliente separada, saldo lógico en **cero jabas y cero aves** por producto/condición/procedencia, Auxiliar asignado para futura aprobación. Diferenciar creación de nueva carga de **autorización de salida**; el sistema no emite salida en el mismo paso de herencia.

**Transacción sugerida:**
1. Autenticar actor de creación y comprobar la facultad específica de crear carga (aún por definir en catálogo; **no asumir que permiso de transferir autoriza crearla**).
2. Adquirir bloqueo de ámbito sobre vehículo/serie de cargas; validar C-001, `previous_load_id`, `fleet_unit_id`, ausencia de otro sucesor incompatible; aplicar `operation_key` idempotente.
3. Resolver asignación de Chofer al nuevo viaje desde registros confiables, con fechas/estado y exclusividad. Si no coincide, **no heredar** y retornar error controlado para que TI/operación asigne Chofer correcto.
4. Filtrar grants de Chofer sobre C-001: acciones permitidas actualmente `transfer.record`, `empty.record`, vigentes en timestamp de creación, no revocadas, perfil activo, función CHOFER vigente. **Nunca copiar `departure.approve` ni `return.release`.**
5. Insertar C-002 y grants heredados para el mismo perfil/carga, `expires_at` igual al de origen, `inherited_from_grant_id` trazable y `creation_request_key` vinculado; auditar cada concesión heredada.
6. Confirmar **en un solo COMMIT** la creación de C-002 y herencia; si falla cualquier control obligatorio, rollback de ambos. Reintentos misma clave devuelven mismos grants, diferente payload falla sin mutaciones.
7. No copiar permisos del Administrador/Auxiliar, no aprobar salida, no generar pesada ni CONTROL. La revocación de C-001 posterior a la creación no debe dejar un estado ambiguo: aplicar las reglas de revocación acordadas abajo.

**Criterio temporal:** fecha de caducidad original se respeta; no renovar vigencia al crear C-002. Si cambia el Chofer a mitad de la cadena, gestionar asignación anterior y nueva de forma explícita y auditable (propuesta), sin entregar derechos al Chofer anterior por herencia ciega.

## D. Revocación — política propuesta para decisión de TI

Existen **dos operaciones distintas**, que NO deben confundirse:

| Modo | Propuesta | ¿Confirmado por negocio? |
|---|---|---|
| `LOAD_ONLY` | Revoca exactamente una concesión en una carga (p. ej., C-002); C-001 y otros grants permanecen salvo que se revoquen por separado | **No**: detalle técnico propuesto |
| `SUBTREE` / revocación general | Revoca la concesión elegida **y todos sus descendientes heredados existentes** (C-001→C-002→C-003). No toca acciones diferentes ni grants manuales ajenos | **No**: propuesta de revocación global segura |

**Recomendación TI:** usar `SUBTREE` cuando se quite a un Chofer un derecho para todos sus viajes descendientes, y `LOAD_ONLY` para un incidente limitado. Presentar una confirmación UI clara del alcance y número de cargas afectadas, sin quitar permisos físicamente transferidos al Chofer sustituto por accidente.

**Precisión importante:** la revocación global NO debe permitir que una operación de creación C-003 reconstruya el derecho a partir de un ancestro revocado. La herencia solo lee permisos vigentes; ejecutar revocación y creación de siguiente carga bajo bloqueos transaccionales compatibles. Toda revocación conserva el historial con `revoked_by`, motivo y timestamp de servidor. Nuevas solicitudes deben fallar inmediatamente consultando la base, no un JWT con claims stale.

**Punto pendiente TI:** decidir si la revocación de un permiso ancestral después de crearse descendientes provoca `SUBTREE` por defecto o exige elección explícita. Hasta validación, **no habilitar un botón ambiguo «Revocar»** en producción. También decidir qué ocurre con accesos directos manuales adicionales sobre una carga descendiente.

## E. Seguridad Supabase y controles de implementación

- **Autenticación:** actor de la operación `auth.uid()` obtenido del contexto validado, `profiles.is_active = true`; no confiar en `user_metadata`, rol/actor/permissions que envíe el navegador. Rol `administrator` de perfil existente no implica derecho operacional ni `permissions.manage` sin bootstrap controlado.
- **Almacenamiento de permisos:** servidor/tabla privada, no embeddear permisos críticos en `app_metadata` como fuente única (revocación debe ser visible al siguiente request; JWT no siempre actualiza).
- **RLS:** `ENABLE` / `FORCE` según estrategia de propiedad; DENY BY DEFAULT en esquema privado y auditoría, sin exponer el esquema T2 en Data API hasta revisión de TI. Política `TO authenticated` sin `USING` no proporciona autorización por carga.
- **SQL privilegiado:** evitar `SECURITY DEFINER` expuesto; si TI justifica una función privada elevada para grants/transacción, `search_path` fijo, sin SQL dinámico, `auth.uid()` resuelto adentro, permiso explícito al ejecutor, logs y revisión peer de escalamiento. Cerrar `EXECUTE` a `PUBLIC`.
- **Concurrencia:** verificar serialización de revocar+heredar y crear dos C-002 con llave repetida; ninguna ventana permite aceptar grant revocado como vigente después del commit.
- **Principio de menor privilegio:** no crear `auxiliar` en `public.app_role`; ni `driver` con poder de administrar o aprobar salida; cada permiso atado a carga/acción y origen.
- **Auditoría:** distinguir `MANUAL_GRANTED`, `AUTO_INHERITED`, `REVOKED_LOAD`, `REVOKED_SUBTREE`, `DENIED`; los logs de decisiones sensibles tienen retención y consulta por gestor aprobadas antes de producción.
- **Seguridad de frontend:** no incluir service-role key en navegador, no dar por hecho autorización por ocultar botones. Los componentes UI solo reflejan respuesta del servidor.

Documentación consultada: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase Data API](https://supabase.com/docs/guides/api/securing-your-api), [Supabase local development](https://supabase.com/docs/guides/local-development/cli-workflows).

## F. Matriz de prueba exigida antes del «GO»

| Caso | Criterio verificable | Entorno |
|---|---|---|
| T01 | C-001→C-002 mismo camión y Chofer activo → herencia de permisos de Chofer vigentes, sin aprobación de salida | PG17 aislado + staging Supabase |
| T02 | Otra unidad, otro Chofer, perfil inactivo, grant vencido/revocado → cero herencias | PG17 aislado + staging |
| T03 | Doble request / dos procesos en paralelo → un solo C-002 y un solo grant por usuario/acción/carga | PG17 **concurrencia real** + staging |
| T04 | Revocación `LOAD_ONLY` → bloquea solo la carga especificada; no borra auditable C-001 | PG17 + staging |
| T05 | Revocación `SUBTREE` → bloquea todos los grants heredados existentes y no reaparece en C-003 | PG17 + staging |
| T06 | Revocación concurrente con herencia → precedencia explícita y ningún privilegio residual | PG17 real + staging |
| T07 | Chofer registra `empty.record`, pero no `departure.approve` ni `return.release` | Supabase **JWT real** + RLS |
| T08 | Auxiliar con función validada aprueba salida y habilita devolución solo con sus permisos | Supabase JWT + RLS |
| T09 | Gestor T2 revoca; usuario intenta de inmediato la operación con token previo | Supabase JWT + RLS |
| T10 | Usuario inactivo, cuenta ajena, `anon`, `qa_viewer`, JWT falsificado, carga ajena | Supabase JWT + RLS |
| T11 | Alteración de metadata de navegador/caller-supplied actor no eleva privilegios | Supabase JWT + RLS |
| T12 | Retroceso/rollback de staging y registros de auditoría sin afectar producción | Staging separado autorizado |

**Importante:** una suite de Node en memoria demuestra solo casos lógicos; un PostgreSQL descartable prueba SQL sin Auth real; solo un **Supabase separado** con cuentas sintéticas y JWT/RLS demuestra las filas T07–T11. No marcar `P10` como verificado desde un mock.

## G. Gates de decisión con TI/Data — obligatorios

| Gate | Aprobación solicitada | Responsable |
|---|---|---|
| P06-A | Mapeo de la función **Auxiliar** a cuentas con roles existentes, por canal privado | TI + Operaciones |
| P06-B | Lista privada de gestores de permisos T2 y mecanismo bootstrap anti-autoelevación | TI/Data + seguridad |
| P06-C | Modalidad de revocación `LOAD_ONLY` / `SUBTREE` y efecto de cambio de Chofer | TI + Funcional |
| P06-D | Contrato de DDL/API/RLS, atomicidad, idempotencia y revisión peer de seguridad | TI/Data |
| P07 | Organización/proyecto staging, owner, modalidad de facturación y costo autorizado | TI/Data + dueño presupuesto |
| P08 | Crear/identificar staging aislado, sin registros reales ni conectores productivos | TI/Data |
| P10 | Ejecutar JWT/RLS/revocación/permiso y documentar evidencias | TI/QA |

**Estado en repo:** P06/P07/P08/P10 siguen **OPEN**; no hay GO para ejecutar SQL productivo. La confirmación de herencia del Chofer NO es autorización para crear staging pago, modificar app ni cambiar roles.

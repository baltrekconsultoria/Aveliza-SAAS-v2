# DB-02-L | P06 — Diseño de implementación operativa de permisos y RLS para Almacén T2

**Fecha:** 2026-11-20 (Perú).  
**Estatus:** CONTRATO TÉCNICO PREPARADO PARA CIERRE CON TI. **No aplicado al esquema operativo.**  
**Proyecto objetivo único:** `tvwjtuotawpamkgtiote`, base compartida por dominios operativos y QA. No crear otro proyecto ni Supabase branch.  
**Dependencias:** [DB-02-J](../db02j/DB02J_P06_PERMISSIONS_INHERITANCE_REVOCATION_TECH_CONTRACT.md) (contrato), [DB-02-K](../db02k/DB02K_SHARED_SUPABASE_QA_EXECUTION_RESULTS_20261120.md) (prueba aislada ejecutada), [DB-02-I](../db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md) (herencia del Chofer confirmada), [preguntas TI DB-02-L](DB02L_TI_DECISION_QUESTIONNAIRE.md).

## 1. Hallazgos reales de metadatos, no de información personal

Consultados en modo lectura a Supabase del cliente:

- `public.profiles(id uuid, role public.app_role, is_active boolean)`; 5 roles existentes: `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`.
- `public.drivers(id, profile_id nullable, status)`, con FK de `profile_id` a `profiles`; `public.driver_fleet_assignments(driver_id,fleet_unit_id,start_date,end_date)`, con FK a `drivers` y `fleet_units`. El perfil de chofer puede no estar asociado y la asignación de unidad no determina por sí sola una carga T2. Historial de conductor debe respetarse.
- Las funciones ya existentes `public.is_admin()`, `public.is_active_user()`, `public.current_user_role()` resuelven `auth.uid()` y `profiles` con `SECURITY DEFINER`, `search_path = ''`. No modificarlas ni reemplazarlas; verificar su privilegio de ejecución únicamente si se pretende reutilizarlas.
- `public.profiles` tiene RLS y lectura `self_or_admin`; las políticas existentes de chofer/unidad exigen rol y usuario activo para gestores de flota. **No extenderlas para conceder acceso T2 indiscriminado**.
- `t2_p06_qa` existe con 5 tablas, RLS forzado, sin políticas, sin functions ejecutables por `anon`/`authenticated`; tras las pruebas, todas sus tablas quedaron vacías. **Es QA cerrada, NO backend operativo ni precedente para exponer funciones sin identidad real**.
- **No existe `t2` productivo**; la propuesta de `t2.loads` de [DB02-A](../db02a/T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql) es DDL explícitamente NO APLICAR. Por lo tanto, una migración de grants por `load_id` no puede declararse lista mientras no se apruebe e implemente el modelo base de cargas T2.
- Conexión compartida aún en Free al momento de verificación; respaldo restaurable **no demostrado**. No tocar tablas de `public`/Auth con cambios de T2 sin autorización y copia verificada.

## 2. Decisiones funcionales cerradas — no volver a preguntar

| Operación de negocio | Funciones habilitadas | Requiere permiso explícito |
|---|---|---|
| `transfer.record` | Auxiliar o Chofer | Cuenta + carga origen |
| `empty.record` | Auxiliar o Chofer | Cuenta + carga retornada; cliente certifica físicamente |
| `return.release` | Auxiliar o Administrador | Cuenta + partida/carga; autorización directa de venta, auditoría |
| `departure.approve` | **Auxiliar** | Cuenta + C-002, solo tras condiciones operativas |
| `permissions.manage` | **Administrador** | Cuenta gestora habilitada; no da facultades operativas implícitas |

**Herencia confirmada:** al crear C-002 sucesora legítima en el **mismo camión**, el Chofer asignado recibe automáticamente los permisos vigentes que ya tenía para C-001. En el contrato actual son `transfer.record` y `empty.record`. No hereda `departure.approve`, `return.release`, privilegios de gestión ni roles. C-002 tiene **nuevo `id_carga`**. Herencia no implica autorización de salida ni pesada nueva.

## 3. Diseño de datos propuesto para producción (aún no SQL ejecutable)

Esquema privado `t2`, **fuera de la Data API por defecto**. No reutilizar ni renombrar `t2_p06_qa`, que contiene tipos e identidades totalmente sintéticas. Las tablas de control propuestas:

| Entidad | Campos críticos / invariantes |
|---|---|
| `t2.loads` | `id uuid PK`, `fleet_unit_id`, `previous_load_id`, estado/retorno, referencia de chofer T2 y unicidad de siguiente carga; FKs a unidad y carga |
| `t2.operational_duties` | `profile_id uuid FK public.profiles`, `duty_code` AUXILIAR/CHOFER/ADMINISTRADOR, `assigned_by`, `assigned_at`, vigencia/revocación; función operativa **no es app_role** |
| `t2.permission_managers` (si TI escoge gestores designados) | `profile_id FK public.profiles`, `enabled_by`, `enabled_at`, `revoked_at`; concesión inicial por procedimiento TI que evita autoelevación |
| `t2.action_grants` | `grant_id uuid PK`, `profile_id`, `load_id FK t2.loads`, `action_code`, validez, modo MANUAL/INHERITED, `origin_grant_id`, revocación, motivo, solicitante |
| `t2.permission_operations` | Idempotencia: `request_key`, tipo de operación, hash canónico del payload, resultado y timestamp del servidor |
| `t2.permission_audit_events` | Auditoría append-only de concesión, herencia, denegación y revocación, incluyendo actor y relación con carga sin secretos |

**Claves/constraints:** FKs y CHECKs de acciones + duty; sin comodines ni nuevos `app_role`; exclusión/conflictos de múltiples grants activos sobre mismo actor+acción+carga; un solo sucesor válido de C-001; `expires_at > granted_at`; referencia de herencia no circular. **Cuidado:** un índice parcial `WHERE revoked_at IS NULL` no libera automáticamente grants expirados; definir reemplazo de registro/estado de vigencia antes del DDL final.

## 4. Estrategia de acceso y RLS propuesta para TI

**Opción técnica recomendada:** conservar `t2` privado y ejecutar comandos de negocio mediante una **capa de servidor/Edge Function cuidadosamente autenticada**, que identifica al actor real con su sesión validada y llama operaciones transaccionales revisadas en PostgreSQL. Una conexión de alto privilegio (incluyendo `service_role`) **puede omitir RLS**; por ello NO se debe basar la autorización final solo en la creencia de que RLS protegerá la llamada privilegiada. Si se usa esa opción, cada comando debe validar la identidad, estado activo, duty, grant por acción/carga y condiciones de negocio **en servidor**, y registrar eventos.

**Alternativa técnica condicionada:** RPC cuidadosamente acotadas con contexto `auth.uid()` ejecutadas bajo un rol mínimo y RLS; **no publicar `SECURITY DEFINER` en `public` ni abrir `EXECUTE` a `PUBLIC` como atajo**. Requiere revisar la configuración real de esquemas expuestos, sesión y privilegios, incluida la posibilidad de llamar funciones en esquemas privados desde la API.

**Política recomendada desde el primer despliegue:**
- `CREATE SCHEMA t2` privado, esquema no añadido a PostgREST, `REVOKE ALL` para `PUBLIC`, `anon`, `authenticated` y otras identidades no autorizadas; `ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY` donde aplique.
- **DENY by default** para tablas de grants/auditoría; ningún `INSERT/UPDATE/DELETE` de esos objetos directamente desde navegador. Si se abre lectura, limitar a cuenta propia y administrador T2 designado, con RLS revisada `USING` y `WITH CHECK`.
- **Nunca** confiar en `raw_user_meta_data`, role/duty/actor_id enviados por frontend, ni en `TO authenticated` sin pertenencia/permiso verificable.
- Revocaciones en transacción y comprobación de grant fresco contra BD en cada operación sensible; no depender del JWT para revocación instantánea.
- Concurrencia: bloquear serie de cargas / unidad para creación C-002 y para revocación concurrente; idempotencia por solicitud + hash, `UNIQUE` de siguiente carga y `UNIQUE` de derecho vigente. `READ COMMITTED` con locks adecuados o nivel más estricto tras prueba de concurrencia.
- No exponer `service_role` en frontend; usar credenciales de backend rotables y limitadas. Auditoría de todas las rutas de ejecución privilegiada; separar permiso de asignar roles/permisos del de ejecutar negocio.

**Estado de decisión:** TI debe elegir cómo se implementará el límite de confianza entre navegador y BD y qué gestores podrán asignar duty/permiso. Una vez respondido, se generará la migración versionada con el CLI vigente; **no se ejecutará el borrador `DB02A` ni se aplicará `t2_p06_qa` como tabla operativa**.

## 5. Flujo crítico C-001 → C-002

1. Validar en servidor carga origen, mismo camión, chofer vigente, destino único, traslado completo y conciliación **0 jabas / 0 aves por producto, condición y procedencia**, certificado físico del cliente registrado por Auxiliar o Chofer y demás gates. La creación de carga es operación independiente de autorizar una nueva salida.
2. En la misma transacción: crear C-002 con nuevo UUID y `previous_load_id`, mantener referencia de unidad/carga, copiar exclusivamente las facultades `transfer.record` y `empty.record` que continúen vigentes para **ese Chofer** y esa unidad; conservar fecha de caducidad original, ID de grant origen y evento `INHERITED`.
3. Si un conductor diferente toma el viaje, **NO copiar automáticamente al antiguo**. Definir con TI cómo conceder al sustituto, validando `public.drivers.profile_id`, roster temporal y registro de carga.
4. Una reejecución con misma `request_key`/payload devuelve el mismo resultado; diferente payload falla, sin duplicados.
5. El Auxiliar — con `departure.approve` propio sobre C-002 y controles operativos — autoriza la nueva salida separadamente. Chofer no puede escalar a esa operación.

## 6. Revocación y propagación

**Política pendiente de elección TI/Funcional**: `LOAD_ONLY` revoca una carga; `SUBTREE` revoca ese grant y sus descendientes automáticos C-002/C-003, sin tocar otros permisos manuales independientes. Se propone **hacer explícito el alcance**, nunca un botón «Revocar» ambiguo.

Evitar resurrección del grant revocado cuando nazca C-003; al heredar consultar vigencia/revocación actual con bloqueo compatible. Retiro de asignación de chofer a unidad debe deshabilitar acceso efectivo aunque haya grants históricos; no borrarlos. Configurar si la revocación de C-001 alcanza descendientes existentes y futuros; no implementarlo por suposición.

## 7. Plan incremental en la misma base (NO GO para permisos reales aún)

| Paso | Operación técnica | Evidencia de salida |
|---|---|---|
| L0 | Cerrar respuestas TI y backup restaurable; confirmar dominio de QA frente a dominio operativo | Firmas, copia/exportación y ensayos de recuperación |
| L1 | Validar DDL de estructura T2 + permisos en PG17 descartable, usando únicamente datos sintéticos | Tests de constraints, FK, concurrencia e idempotencia |
| L2 | Aplicar en proyecto compartido **solo** esquema privado T2 y estructura base *aprobados*, sin grants al frontend ni modificación de `public` | Catalog diff, NO policies de apertura y sin datos reales |
| L3 | Desplegar capa de servidor para operaciones T2 sin exponer directamente grants; JWT verificado, role/duty, permiso por carga | Pruebas negativas contra cuentas ficticias, sin impacto de apps existentes |
| L4 | Probar revocación efectiva, herencia y doble solicitud concurrente con cuentas QA | Evidencia JWT/RLS/servidor, alertas y rollback |
| L5 | Activar por feature flag/domino de QA y después del GO funcional una liberación gradual | Acta de GO y plan de reversión |

**No afirmar que L2–L5 ya fueron ejecutados.** El único esquema que actualmente existe en el proyecto para este trabajo es `t2_p06_qa`; la implementación operativa se diseñó aquí, no se desplegó.

## 8. Criterios de aceptación negativos obligatorios

- `anon`, `qa_viewer`, usuario inactivo, chofer sin asignación, Auxiliar sin duty, cuenta/actor falsificado y carga ajena: **denegado** en servidor.
- Chofer con `empty.record` no puede `departure.approve`, `return.release` ni `permissions.manage`.
- Administrador gestor sin grant operativo no autoriza salida ni mueve stock; Auxiliar no puede administrar concesiones por defecto.
- Revocar grant y repetir operación con JWT todavía válido devuelve **denegación**; tampoco la recupera vía C-003.
- Dos solicitudes simultáneas para C-002 producen un solo sucesor/resultado idempotente.
- `client_empty_certificate` sin saldo físico cero, o saldo cero sin certificado cliente, bloquean la salida.
- Ningún cambio toca `public.profiles`, `public.drivers`, el roster o políticas de módulos existentes sin migración y revisión específicas.

## 9. Gates que deben permanecer abiertos

- **P01:** catálogo comercial, casos de aves sueltas, jabas vacías, mortandad, pesadas/kg.
- **P06:** identidad de Auxiliar/gestores, fuente y ámbito de grants, revocación, endpoint/SQL transaccional, pruebas reales de JWT/RLS.
- **P07/P08:** mismo Supabase autorizado para QA lógica; falta backup/plan de recuperación, aislamiento y aprobación de la próxima migración operativa.
- **P10:** pruebas de JWT reales, control RLS/servidor y privilegios frente a cargas ajenas.
- **No realizar DDL operativo** hasta revisión de respuestas y controles de restauración del proyecto compartido.

## Referencias

- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase API Security](https://supabase.com/docs/guides/api/securing-your-api)
- [Supabase Auth JWT](https://supabase.com/docs/guides/auth/jwts)
- [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups)
- Changelog Supabase 2026-11-04: CLI v3 apunta local por defecto; desde 2026-11-16 merges de Supabase branches requieren privilegio productivo (no usamos branches aquí).

# PERSIST-07.3B.3.2 — Migración formal de réplica de pedidos

**Estado:** candidata corregida y certificada en PostgreSQL 17 desechable con rol Supabase-managed.  
**Base de integración:** `development` en `c1076d0c375d8109170eaacef6d9cd8adbce23f0`.  
**Entorno remoto:** Supabase compartido `tvwjtuotawpamkgtiote`, auditado en lectura; esta entrega no lo modifica.

## Alcance

La migración materializa las 11 tablas certificadas en PERSIST-07.3B.3.1, en dos esquemas nuevos:

- `persist07_sales`: datos privados, versiones, cursores, incidencias, recibos y overrides.
- `persist07_sales_api`: funciones internas con propietarios NOLOGIN de mínimo privilegio.
- Cuatro wrappers en `public`: lectura autenticada y tres operaciones server-side de sincronización.

No altera `public.purchase_orders`, `public.purchase_order_items`, `public.profiles`, `auth.sessions`, `t2`, `persist06_*`, `persist07_identity_review` ni `persist07_rpc_review`.

## Dependencias existentes verificadas en Supabase

- `public.profiles(id, role, is_active)`.
- `auth.sessions(id, user_id, not_after)`.
- `auth.uid()`.
- `extensions.digest(bytea,text)` de pgcrypto.
- Roles Supabase `anon`, `authenticated`, `service_role` y `authenticator`.

La migración verifica estas precondiciones y aborta si los esquemas, roles o RPC de réplica ya existen. No recrea la infraestructura Supabase.

## Ajustes sobre la fixture certificada

1. Se retiró el bootstrap ficticio de roles Supabase, Auth, perfiles y pgcrypto.
2. Se corrigió la validación de `source_change` nulo.
3. Los registros con revisión ausente pueden conservar payload y una versión `unversioned:<sha256>`, acompañados por su incidencia.
4. `REBASELINE` reinicia una sola vez el cursor, invalida la barrera de baseline de esa lista y, al completar la enumeración, crea tombstones versionados para filas no observadas. Una página fallida no ejecuta esa limpieza.
5. Las ocurrencias de incidencias se incrementan una vez por ejecución, no por cada página que vuelve a reconciliar la misma fila.
6. El ownership de funciones usa una membresía temporal `SET TRUE / INHERIT FALSE` para el rol de migraciones; se revoca después del `ALTER FUNCTION OWNER`.
7. El bootstrap de CI reproduce el rol Supabase-managed `postgres` sin SUPERUSER y con `CREATEROLE`, `CREATEDB`, `BYPASSRLS` y `REPLICATION`.
8. `sync_start` reserva el cursor con `last_run_id`; el mismo run puede reanudar `NEXT_PAGE`, y un run nuevo solo toma el cursor cuando el anterior falló y el tipo coincide.
9. `sync_apply_page` valida que el run sea propietario del cursor antes de confirmar una página.
10. Las incidencias fuente se resuelven al revalidar un elemento con revisión presente o tombstone explícito; las incidencias de enlace se resuelven al recuperar un vínculo válido o ser sustituidas por una revisión nueva. No se eliminan filas históricas.

## Seguridad

- RLS y FORCE RLS en las 11 tablas.
- Roles internos `aveliza_p07_sales_reader` y `aveliza_p07_sales_writer`: NOLOGIN, NOBYPASSRLS.
- Sin grants directos de tablas a `anon`, `authenticated` ni `service_role`.
- Reader limitado a PRODUCTIVE y a perfiles activos administrator/buyer con sesión Auth vigente.
- Worker invoca únicamente las RPC de servicio; cursores y payloads raw no se devuelven a Aveliza.
- No se instala una RPC de escritura de overrides.

## Certificación CI — PASS

La Action `persist07-sales-order-replica-migration` pasó en PostgreSQL 17 desechable, ejecutando la migración como `postgres_managed`, un login no-superusuario con `CREATEROLE`, `CREATEDB`, `BYPASSRLS` y `REPLICATION`, separado del bootstrap superusuario. Las sesiones PostgREST sintéticas usan una conexión `authenticator` independiente.

- Push: [Run 45898413819 — SUCCESS](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45898413819)
- Pull request: [Run 45898419888 — SUCCESS](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45898419888)
- Resultado: `PERSIST07_SALES_ORDER_REPLICA_MIGRATION_PASS`.
- Verificaciones: 11 tablas RLS/FORCE RLS, transferencia de ownership, revocación de membresías temporales, reanudación BASELINE/DELTA, takeover de ejecución fallida del mismo tipo, idempotencia, rollback, resolución de incidencias fuente y de mapeo, rebaseline/tombstones, roles/RPC, denegaciones y preservación de tablas T1 y esquemas P07 existentes.

La certificación es desechable/sintética. No demuestra todavía instalación ni lectura conectada sobre el Supabase alojado.

## Resultado de las correcciones del PR #55

Las tres correcciones solicitadas están implementadas y cubiertas: transferencia de propietarios con privilegios administrados, recuperación de cursores interrumpidos y resolución de incidencias revalidadas. La Action no aplica cambios al proyecto Supabase alojado.

## Límite de aplicación remota

La auditoría de migraciones mostró que Supabase ya registra `20261125225754_persist07_closed_rpc_install`, mientras el corte `development` consultado no contiene todavía la migración y dependencias P06/P07 de la rama PR #53. La reconciliación de ese historial debe cerrarse antes de aplicar nuevas migraciones remotas. Esta rama no ejecuta DDL/DML alojado, no cambia grants, no despliega Netlify y no activa sincronización.

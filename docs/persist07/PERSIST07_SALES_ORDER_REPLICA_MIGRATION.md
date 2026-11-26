# PERSIST-07.3B.3.2 — Migración formal de réplica de pedidos

**Estado:** candidata en rama independiente; CI de PostgreSQL desechable pendiente.  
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

## Seguridad

- RLS y FORCE RLS en las 11 tablas.
- Roles internos `aveliza_p07_sales_reader` y `aveliza_p07_sales_writer`: NOLOGIN, NOBYPASSRLS.
- Sin grants directos de tablas a `anon`, `authenticated` ni `service_role`.
- Reader limitado a PRODUCTIVE y a perfiles activos administrator/buyer con sesión Auth vigente.
- Worker invoca únicamente las RPC de servicio; cursores y payloads raw no se devuelven a Aveliza.
- No se instala una RPC de escritura de overrides.

## Certificación pendiente

La Action `persist07-sales-order-replica-migration` prueba la migración en PostgreSQL 17 desechable con una base Supabase-compatible: baseline, dos listas, replay, conflictos, rollback, missing revision, tombstones, rebaseline completo, RLS, roles, RPC y preservación de objetos T1/P07 preexistentes.

## Límite de aplicación remota

La auditoría de migraciones mostró que Supabase ya registra `20261125225754_persist07_closed_rpc_install`, mientras el corte `development` consultado no contiene todavía la migración y dependencias P06/P07 de la rama PR #53. La reconciliación de ese historial debe cerrarse antes de aplicar nuevas migraciones remotas. Esta rama no ejecuta DDL/DML alojado, no cambia grants, no despliega Netlify y no activa sincronización.

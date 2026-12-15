# Persistencia de evaluación: preflight de propietario

14/12/2026. Preparación para Alexis; no ejecuta cambios ni concede acceso.

El candidato de Codex 1 `769af6839d66daa86bb719715ad2afb6f76aab86` pasó el ensayo Auth/PostgREST desechable en CI `49439027272` sobre `b42d1a1741a31b5124de01a993e0dcc486e0a111`. No certifica propietario, RLS alojada ni concurrencia con el revocador. La persistencia es solo de evaluación y las capturas son simuladas.

## Comprobación administrativa de metadatos

En el proyecto y entorno que Alexis confirme, desde una sesión administrativa individual, ejecutar solo lectura. La salida contiene nombres de roles y políticas; mantenerla en el canal privado de administración.

```sql
select n.nspname as schema_name, c.relname, pg_get_userbyid(c.relowner) as owner,
       c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname,c.relname) in (('auth','sessions'),('public','profiles'),
 ('p07_verified_scope','order_grants'),('persist07_sales_api','individual_read_grants'))
order by 1,2;

select schemaname,tablename,policyname,roles,cmd,qual,with_check
from pg_policies
where (schemaname,tablename) in (('auth','sessions'),('public','profiles'),
 ('p07_verified_scope','order_grants'),('persist07_sales_api','individual_read_grants'))
order by 1,2,3;

select current_user, session_user, r.rolsuper, r.rolcreaterole, r.rolbypassrls,
       pg_has_role(current_user,'supabase_auth_admin','USAGE') as auth_owner_usage
from pg_roles r where r.rolname=current_user;
```

## Decisión técnica e intervención

- La comprobación existente `p07_verified_order_scope_v1`/`can_read_orders` no adquiere locks y no sustituye una frontera transaccional para revocaciones.
- Evaluar un propietario dedicado `NOLOGIN NOBYPASSRLS` para funciones y tablas privadas; necesita acceso selectivo y privilegio UPDATE limitado para los `FOR SHARE`. Con RLS activa y, en P07, forzada, requiere políticas aplicables además de GRANT. Verificar también la política de UPDATE necesaria para los locks; un GRANT de columna concede una capacidad de modificación real.
- `auth.sessions` pertenece a `supabase_auth_admin`: el acceso SELECT/UPDATE efectivo de `postgres` no acredita autoridad para crear una política. Alexis/TI debe confirmar el mecanismo soportado o ejecutar esa parte con el propietario autorizado. Alternativa: un helper de seguridad con alcance estrecho, propiedad y privilegios aprobados, que adquiera locks transaccionales; no se ha acreditado que exista uno ya instalado. Evitar un rol con BYPASSRLS como solución por defecto.
- Antes de habilitar, preparar en un único paquete revisable: rol y propiedad, GRANT mínimos, políticas de SELECT/UPDATE necesarias, funciones y esquema privado, alcance individual/jornada/vigencia, preflight de privilegios y prueba de denegación. No ampliar roles existentes por conveniencia. El operador debe autorizar específicamente cambios de seguridad y el owner habilitado ejecutarlos.
- Reversión: conservar definiciones y concesiones anteriores en custodia privada; revocar el alcance de evaluación y cerrar la interfaz primero; retirar solo objetos/políticas/GRANT creados por el paquete tras verificar dependencias y referencias; conservar los registros de evaluación según la decisión de custodia. No alterar políticas existentes ni borrar datos automáticamente. La reversión exacta requiere el diff real y revisión antes de ejecutar.
- Ensayar en entorno desechable con owner propuesto, JWT real y RLS forzada: acceso propio y denegaciones, logout, caducidad, revocaciones de sesión/perfil/scope/grant individual/order grant en ambos órdenes y lotes F51B, timeouts/deadlocks con rollback y recibo idempotente. Un `40P01`/`55P03` debe conservar la sesión y no dejar escritura parcial; no afirmar ausencia de deadlocks sin prueba.

# Catálogo de Transportistas

> **Historical document.** Pre-migration design doc — Transportistas is now fully implemented and connected to the UI. For the current source of truth see [docs/CATALOGS.md](CATALOGS.md). Kept for its historical record of the original code-generation/immutability design rationale.

## Objetivo

`public.carriers` es el catálogo Cloud canónico de empresas transportistas. Usa
un UUID como clave relacional durable y un código visible `TR-*` generado por
PostgreSQL.

## Alcance actual

Esta fundación crea exclusivamente la tabla, secuencia, funciones, triggers,
restricciones, RLS y privilegios del catálogo. No integra todavía el frontend,
Pedidos, Rutas, Choferes, Unidades, Carretas ni Gestión de Flota.

La migración no inserta datos. Los valores legacy `TransAveliza`, `LogiSwift` y
`RutaNacional` son demostrativos y no se migran ni se usan como seeds.

## Esquema

| Columna | Tipo | Nulable | Origen |
|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` |
| `code` | `text` | No | Trigger PostgreSQL |
| `name` | `text` | No | Aplicación |
| `is_active` | `boolean` | No | Aplicación; `true` por defecto |
| `created_at` | `timestamptz` | No | Servidor |
| `updated_at` | `timestamptz` | No | Servidor |
| `created_by` | `uuid` | Sí | `auth.uid()`; FK `auth.users`, `ON DELETE SET NULL` |
| `updated_by` | `uuid` | Sí | `auth.uid()`; FK `auth.users`, `ON DELETE SET NULL` |

No existen `legacy_id`, RUC, dirección, teléfono, correo, contacto, propietario,
operador, tipo de transportista ni datos de flota.

## Generación de códigos

`public.carrier_code_seq` es `bigint`, inicia en 1, incrementa en 1 y no usa
`CYCLE`. `public.tg_carriers_assign_code()` consume `nextval` antes del INSERT:

| Secuencia | Código |
|---:|---|
| 1 | `TR-001` |
| 9 | `TR-009` |
| 10 | `TR-010` |
| 999 | `TR-999` |
| 1000 | `TR-1000` |

`lpad(..., 3, '0')` fija un mínimo, no un máximo, por lo que no trunca números
superiores a 999. `nextval` es seguro bajo concurrencia y puede dejar huecos;
los valores no se reutilizan. El bucle omite códigos ya ocupados sin usar
`MAX(code)` ni `COUNT(*)`; esto permite recuperarse si una restauración deja la
tabla adelantada respecto de la secuencia. Si todos los valores siguientes
estuvieran ocupados, `nextval` termina alcanzando el límite de la secuencia y
sale mediante el error controlado, por lo que no depende de un ciclo infinito.

Ante `sequence_generator_limit_exceeded`, la función emite SQLSTATE `2200H`
con un diagnóstico administrativo. El trigger es `SECURITY DEFINER`, pertenece
a `postgres`, usa `SET search_path = ''`, no acepta parámetros de cliente y no
puede invocarse directamente desde roles de aplicación.

No existe excepción basada en `session_user`, `current_user`, ausencia de JWT
ni rol administrativo: toda inserción que dispare el trigger recibe un código
nuevo. Esta es una desviación deliberada respecto de Productos y
Proveedores/Granjas, cuyos triggers admiten códigos explícitos desde una sesión
`postgres` para importaciones controladas. Transportistas no importa códigos
legacy ni seeds, así que esa capacidad sería un bypass funcional innecesario.

La secuencia es independiente y conserva el `OWNED BY NONE` implícito de
`CREATE SEQUENCE`, igual que las secuencias de los catálogos anteriores. No está
asociada a una columna `serial` o `identity`; su ciclo de vida se administra en
la misma migración que la tabla y el trigger.

## Restricciones

- `carriers_code_key`: unicidad global de `code`.
- `carriers_code_format`: `TR-` seguido por al menos tres dígitos y un valor
  distinto de cero, sin conversiones numéricas de texto.
- `carriers_name_not_blank`: `btrim(name)` debe tener entre 1 y 160 caracteres.
- `carriers_name_normalized_key`: unicidad global sobre
  `lower(btrim(name))`, incluidos registros inactivos.

Así, `Transportes Norte`, ` transportes norte` y `TRANSPORTES NORTE` son el
mismo nombre para unicidad. Los espacios internos no se eliminan:
`Transportes Del Norte` no se transforma en `TransportesDelNorte`.

El máximo de 160 caracteres se conserva como convención explícita ya aplicada
a nombres de Productos, Proveedores y Granjas. No procede de una limitación de
PostgreSQL. Como los transportistas legacy son datos demo que no se importarán,
no se identificó un dato válido existente que exceda ese máximo; cualquier
ampliación futura debe decidirse de forma común para todos los catálogos.

## Auditoría e inmutabilidad

`public.tg_carriers_set_audit_fields()` es `SECURITY INVOKER`, pertenece a
`postgres` y usa `SET search_path = ''`.

- INSERT: servidor define ambos timestamps y ambos actores.
- UPDATE: preserva `id`, `code`, `created_at` y `created_by`; actualiza
  `updated_at` y `updated_by`.
- El cliente no tiene privilegios de escritura sobre UUID, código ni auditoría.
- Si una operación administrativa real no tiene JWT, `auth.uid()` devuelve
  `NULL`: en INSERT ambos actores quedan `NULL`; en UPDATE `created_by` se
  preserva y `updated_by` pasa a `NULL`. Las columnas son nulables para admitir
  expresamente ese contexto.

Los triggers se ejecutan alfabéticamente: `carriers_assign_code` antes de
`carriers_set_audit_fields`. Ambos son `BEFORE`, de modo que el código existe
antes de evaluar constraints y la auditoría escribe después los timestamps y
actores. El orden es determinista, pero no constituye una dependencia delicada:
en INSERT las funciones modifican conjuntos distintos de columnas.

## RLS

RLS está habilitado en `public.carriers`.

| Operación | Política | Regla |
|---|---|---|
| SELECT | `carriers_select_authorized_roles` | Perfil activo con rol `administrator`, `buyer` o `t1_programmer` |
| INSERT | `carriers_insert_administrators` | `public.is_admin()` |
| UPDATE | `carriers_update_administrators` | `public.is_admin()` en `USING` y `WITH CHECK` |
| DELETE | Ninguna | Denegado |

La lectura incluye activos e inactivos. `driver`, perfiles inactivos, usuarios
sin perfil y `anon` no cumplen la política.

## Grants

Antes de conceder acceso se revoca todo privilegio de tabla a `PUBLIC`, `anon`,
`authenticated` y `service_role`.

| Rol | Tabla |
|---|---|
| `authenticated` | `SELECT`; `INSERT (name, is_active)`; `UPDATE (name, is_active)` |
| `anon` | Ninguno |
| `PUBLIC` | Ninguno |
| `service_role` | Ninguno directo en esta fase |

No se concede `DELETE`. La secuencia no tiene acceso para estos cuatro roles.
Ambas funciones trigger revocan `EXECUTE` a esos mismos roles. Los helpers
existentes `is_active_user()`, `current_user_role()` e `is_admin()` conservan
sus grants aprobados porque las políticas los necesitan.

## Activación y hard delete

`is_active` permite desactivar y reactivar. Ambos estados siguen siendo
consultables para los tres roles lectores. No existe regla relacional adicional
en esta fase porque las dependencias todavía no están migradas.

No hay política ni grant de DELETE. La aplicación futura deberá desactivar,
nunca eliminar físicamente.

## Compatibilidad legacy y dependencias pospuestas

Se mantienen intactos:

- `Carrier` legacy y su duplicación temporal en `App.tsx`;
- `STORAGE_KEYS.CARRIERS` y `aveliza_carriers_master`;
- modo mock, normalización desde Choferes y pedidos con `carrier: string`;
- rutas y asignaciones de flota.

El catálogo Cloud puede integrarse primero. Fases posteriores deberán decidir y
migrar, por separado:

1. Choferes a `carrier_id`.
2. Pedidos a FK y/o snapshot de nombre.
3. Rutas a FK, snapshot o derivación explícita.
4. Propiedad u operación de Unidades y Carretas.
5. Asignaciones de Gestión de Flota.

## Contrato de errores futuro

| Señal PostgreSQL/PostgREST | Código de repositorio |
|---|---|
| `23505` + `carriers_name_normalized_key` | `duplicate_carrier_name` |
| `23505` + `carriers_code_key` | `duplicate_carrier_code` |
| `2200H` | `code_sequence_exhausted` |
| `42501` o HTTP 403 | `forbidden` |
| HTTP 401 o equivalente PostgREST | `unauthenticated` |
| `PGRST116` | `no_result` |
| Error de red | `connection` |
| Resto | `unknown` |

La UI futura no debe mostrar mensajes técnicos crudos de PostgreSQL.

## Consultas QA propuestas

Estas consultas son para un entorno local o QA controlado. No deben ejecutarse
destructivamente contra Cloud durante esta fase.

### Tabla vacía, RLS, owner y esquema

```sql
select count(*) from public.carriers;

select c.relname, c.relrowsecurity, pg_catalog.pg_get_userbyid(c.relowner) as owner
from pg_catalog.pg_class as c
where c.oid = 'public.carriers'::regclass;

select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'carriers'
order by ordinal_position;
```

### Políticas y ausencia de DELETE

```sql
select policyname, cmd, roles, qual, with_check
from pg_catalog.pg_policies
where schemaname = 'public' and tablename = 'carriers'
order by policyname;

select not exists (
  select 1
  from pg_catalog.pg_policies
  where schemaname = 'public'
    and tablename = 'carriers'
    and cmd = 'DELETE'
) as has_no_delete_policy;
```

### Grants de tabla y columna

```sql
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'carriers'
order by grantee, privilege_type;

select grantee, privilege_type, column_name
from information_schema.role_column_grants
where table_schema = 'public' and table_name = 'carriers'
order by grantee, privilege_type, column_name;
```

### Secuencia

```sql
select sequencename, data_type, start_value, increment_by, cycle,
       pg_catalog.pg_get_userbyid(c.relowner) as owner
from pg_catalog.pg_sequences as s
join pg_catalog.pg_class as c
  on c.relname = s.sequencename
 and c.relnamespace = 'public'::regnamespace
where s.schemaname = 'public'
  and s.sequencename = 'carrier_code_seq';

select coalesce(role.rolname, 'PUBLIC') as grantee, acl.privilege_type
from pg_catalog.pg_class as seq_class
cross join lateral pg_catalog.aclexplode(seq_class.relacl) as acl
left join pg_catalog.pg_roles as role on role.oid = acl.grantee
where seq_class.oid = 'public.carrier_code_seq'::regclass
order by grantee, acl.privilege_type;
```

La salida no debe contener `PUBLIC`, `anon`, `authenticated` ni `service_role`.

La ausencia de vínculo `OWNED BY` puede comprobarse con:

```sql
select not exists (
  select 1
  from pg_catalog.pg_depend as dependency
  where dependency.classid = 'pg_catalog.pg_class'::regclass
    and dependency.objid = 'public.carrier_code_seq'::regclass
    and dependency.deptype = 'a'
) as is_owned_by_none;
```

### Funciones, owner, search_path y EXECUTE

```sql
select p.proname,
       pg_catalog.pg_get_userbyid(p.proowner) as owner,
       p.prosecdef,
       p.proconfig,
       pg_catalog.pg_get_function_identity_arguments(p.oid) as arguments
from pg_catalog.pg_proc as p
where p.oid in (
  'public.tg_carriers_assign_code()'::regprocedure,
  'public.tg_carriers_set_audit_fields()'::regprocedure
)
order by p.proname;

select p.proname,
       coalesce(role.rolname, 'PUBLIC') as grantee,
       acl.privilege_type
from pg_catalog.pg_proc as p
cross join lateral pg_catalog.aclexplode(p.proacl) as acl
left join pg_catalog.pg_roles as role on role.oid = acl.grantee
where p.oid in (
  'public.tg_carriers_assign_code()'::regprocedure,
  'public.tg_carriers_set_audit_fields()'::regprocedure
)
order by p.proname, grantee;
```

La salida no debe contener grants `EXECUTE` para `PUBLIC`, `anon`,
`authenticated` ni `service_role`.

### Triggers y restricciones

```sql
select t.tgname, pg_catalog.pg_get_triggerdef(t.oid)
from pg_catalog.pg_trigger as t
where t.tgrelid = 'public.carriers'::regclass
  and not t.tgisinternal
order by t.tgname;

select con.conname, con.contype, pg_catalog.pg_get_constraintdef(con.oid)
from pg_catalog.pg_constraint as con
where con.conrelid = 'public.carriers'::regclass
order by con.conname;

select indexname, indexdef
from pg_catalog.pg_indexes
where schemaname = 'public' and tablename = 'carriers'
order by indexname;
```

### Código, unicidad, inmutabilidad y auditoría

Ejecutar cada bloque por separado como administrador activo. Los bloques que
esperan un error deben terminar con `ROLLBACK`; un error PostgreSQL aborta la
transacción actual y no permite continuar con las comprobaciones siguientes.

Generación, auditoría e inmutabilidad:

```sql
begin;

insert into public.carriers (name)
values ('Transportes Norte')
returning id, code, name, is_active, created_at, updated_at, created_by, updated_by;

-- Debe conservar code, created_at y created_by.
update public.carriers
set name = 'Transportes Norte Actualizado'
where name = 'Transportes Norte'
returning *;

-- Debe fallar por privilegio de columna desde authenticated.
update public.carriers
set code = 'TR-999'
where name = 'Transportes Norte Actualizado';

rollback;
```

La última sentencia debe fallar por privilegio de columna. Después del error,
ejecutar `ROLLBACK` manualmente si el cliente SQL detiene el bloque.

Unicidad normalizada, en otra transacción:

```sql
begin;

insert into public.carriers (name) values ('Transportes Norte');

-- Debe fallar con carriers_name_normalized_key.
insert into public.carriers (name) values (' transportes norte');

rollback;
```

Tras el error esperado, ejecutar `ROLLBACK` manualmente. Para revisar la lógica
del formato sin manipular triggers ni secuencias:

```sql
select candidate,
       candidate ~ '^TR-[0-9]{3,}$' and candidate !~ '^TR-0+$' as valid_format
from (
  values
    ('TR-001'),
    ('TR-009'),
    ('TR-010'),
    ('TR-999'),
    ('TR-1000'),
    ('TR-000'),
    ('TR--001'),
    ('TR-ABC'),
    (' TR-001'),
    ('TR-001 ')
) as samples(candidate);
```

Defensa del trigger de inmutabilidad, exclusivamente desde una conexión local
o QA como propietario técnico `postgres`:

```sql
begin;

insert into public.carriers (name)
values ('QA Inmutabilidad')
returning id, code, created_at, created_by;

-- Anotar los cuatro valores devueltos y sustituir los literales siguientes.
update public.carriers
set id = gen_random_uuid(),
    code = 'TR-999999',
    created_at = '2000-01-01 00:00:00+00',
    created_by = coalesce(
      (select existing_user.id from auth.users as existing_user limit 1),
      gen_random_uuid()
    )
where name = 'QA Inmutabilidad'
returning id, code, created_at, created_by, updated_at, updated_by;

rollback;
```

El segundo resultado debe conservar exactamente `id`, `code`, `created_at` y
`created_by` del INSERT. Esta prueba complementa —no sustituye— la comprobación
de grants por columna de `authenticated`.

### Comportamiento por rol

Con JWT/sesiones QA para cada perfil:

```sql
select id, code, name, is_active from public.carriers order by code;
insert into public.carriers (name) values ('QA Transportista');
update public.carriers set is_active = false where name = 'QA Transportista';
delete from public.carriers where name = 'QA Transportista';
```

Resultados esperados:

| Rol | SELECT | INSERT | UPDATE | DELETE |
|---|---:|---:|---:|---:|
| `administrator` activo | Sí | Sí | Sí | No |
| `buyer` activo | Sí | No | No | No |
| `t1_programmer` activo | Sí | No | No | No |
| `driver` activo | No | No | No | No |
| Perfil inactivo | No | No | No | No |
| `anon` | No | No | No | No |

### Concurrencia

En dos sesiones de administrador activo, ejecutar simultáneamente:

```sql
begin;
insert into public.carriers (name) values ('QA Concurrente A') returning code;
commit;
```

```sql
begin;
insert into public.carriers (name) values ('QA Concurrente B') returning code;
commit;
```

Ambas inserciones deben completar con códigos diferentes. El orden de los
códigos no garantiza el orden de commit y los huecos son válidos.

# Permisos y vigencias (leído en la base el 24/12/2026, mañana)

## Cómo se autoriza

- **Rol de la cuenta** (`profiles.role`): `administrator`, `net09_viewer`, `driver`, …
- **Función T2** (`t2.operational_duties`): `T2_PESADOR`, `T2_SUPERVISOR`, `T2_SUPERIOR`. Necesaria para abrir jornadas y escribir en ellas. No hay pantalla para asignarla: es SQL.
- **Jornada** (`f2_eval_private.actor_scope`): se abre y renueva sola al elegir la fecha (hoy a hoy+7 para las nuevas).
- **Lectura de rutas T1** (`net09_t1_private.route_grants`): se concede sola al abrir la jornada, solo destino de la sede.
- **Salida de camiones** (`f2_eval_private.des_exit_scope`): por persona y jornada; **no es automática**.

## Matriz

| Persona | Rol | Función T2 | Jornadas vigentes | Autorización de salida |
| --- | --- | --- | --- | --- |
| Juan | `net09_viewer` | Supervisor, sin vencimiento | 01, 02, 03, 23, 24 y 26/12 (hasta 28/12 00:00; se renuevan al abrirlas) | 02/12 y 24/12, hasta 25/03/2027 |
| Roberto | `administrator` | Pesador, sin vencimiento | 02 y 03/12 (hasta 25/12 16:00; se renuevan al abrirlas) | 03/12, hasta 25/03/2027 |
| Alexis | `administrator` | **Ninguna** | Ninguna | Ninguna |

**Acción pendiente para Alexis:** sin función T2 no puede abrir jornadas ni pesar. Se propuso darle Pesador sin vencimiento (la función mínima para operar; sin autorización de salida); ver HANDOFF para saber si se autorizó y aplicó.

`supervisor_scope` (02 y 03/12) vence el 25/12 y no se prolonga; es del esquema anterior por jornada.

## Procedimientos (requieren autorización del responsable; `psql` como `postgres`)

Asignar una función (sustituir los valores; no guardar identificadores en el repositorio):
```sql
insert into t2.operational_duties(profile_id,duty_code,assigned_by,reason)
values ('<uuid de la cuenta>','T2_PESADOR','<uuid de quien autoriza>','<motivo>');
```
Revocar:
```sql
update t2.operational_duties set revoked_at=now(),revoked_by='<uuid de quien autoriza>',reason='<motivo>'
where profile_id='<uuid de la cuenta>' and duty_code='T2_PESADOR' and revoked_at is null;
```

### Salida en una jornada nueva

La reunión **no definió quién autoriza las salidas** de jornadas nuevas; no conceder a todos los pesadores. Cuando se defina (plantilla **no ensayada**; probar primero con `rollback` en lugar de `commit`):
```sql
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set local role f2_eval_executor;
insert into f2_eval_private.des_exit_scope(actor,day,expires_at)
values ('<uuid del responsable>', date '<AAAA-MM-DD>', timestamptz '<AAAA-MM-DD> 23:59 America/Lima');
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;
```

## Vencimientos y avisos

| Qué | Vence | Efecto | Responsable |
| --- | --- | --- | --- |
| Secreto de cliente de Microsoft Entra | **Desconocido** | Dejan de cargar pedidos, clientes y zonas | TI |
| Salidas ya concedidas | 25/03/2027 00:00 | No se autorizan esas salidas | Alexis |
| Disponibilidad QA del 03/12 | 24/03/2027 | Solo pruebas | Alexis |
| Jornadas y lecturas T1 | 1–4 días | Ninguno: se renuevan al abrir | — |
| Funciones T2 | Sin vencimiento | — | — |

No hay infraestructura de correo lista para reutilizar y no se envió ningún aviso. **Propuesta (sin implementar):** recordatorios a las 08:00 de Lima a 30, 7 y 1 día. Para las salidas: **23/02/2027, 18/03/2027 y 24/03/2027**. Para Entra: anotar la fecha en cuanto TI la confirme y crear los tres recordatorios en el calendario del equipo. Destinatarios por coordinar.

Consulta rápida de funciones vigentes:
```sql
select p.role, d.duty_code, d.valid_until from t2.operational_duties d join public.profiles p on p.id=d.profile_id where d.revoked_at is null order by 1,2;
```

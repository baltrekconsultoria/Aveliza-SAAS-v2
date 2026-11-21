# DB-02-N — Asignación temporal QA DRV-030 / UNT-016 (2026-11-21)

## Autorización y alcance

TI autorizó expresamente crear la asignación temporal entre la ficha `public.drivers.code=DRV-030` y la unidad `public.fleet_units.code=UNT-016` en el **Supabase compartido existente** (`tvwjtuotawpamkgtiote`), sin alterar rutas históricas y con limpieza al cerrar el QA. La identidad Auth ya asociada a DRV-030 se conserva, sin cambio de contraseña ni `profile_id`.

## Preflight de solo lectura

- DRV-030: `status=active`, perfil asociado `role=driver` e `is_active=true`; login directo Supabase Auth **PASS** reportado por TI, con limpieza posterior de credenciales en su PowerShell.
- UNT-016: `status=active`, `vehicle_type=tractor`.
- Sin asignaciones actuales o futuras del conductor o la unidad; sin rutas de fecha actual/futura; sin cargas T2 de esa unidad.
- Existen **45 rutas históricas** `status=scheduled` con fecha anterior a la creación de esta asignación. Se mantienen intactas; no implican cero dependencia operativa futura.
- DRV-030 tiene `carrier_id NULL`; UNT-016 tiene transportista registrado. Las asignaciones históricas de la pareja utilizaron el `carrier_id` de UNT-016.
- Se inspeccionaron restricciones, índices, disparador `public.tg_driver_fleet_assignments_normalize_audit`, estado RLS y esquema antes de insertar.

## Escritura autorizada y verificación posterior

Se insertó **exactamente una fila** en `public.driver_fleet_assignments` mediante una única sentencia con guardas `NOT EXISTS`, bloqueos de filas y patrón de prueba inequívoco:

| Campo | Valor |
|---|---|
| `id` | `e2b1c182-ac96-4055-97db-4ada6cb12c06` |
| `driver_id` | Referencia existente a DRV-030 |
| `fleet_unit_id` | Referencia existente a UNT-016 |
| `carrier_id` | Transportista existente de UNT-016 |
| `trailer_id` | `NULL` |
| `start_date` | `2026-11-21` |
| `end_date` | `2026-11-21` (fecha inclusive) |
| `observations` | `QA-DB02N-TEMP-20261121-DRV030-UNT016` |

**Postflight PASS:** `driver_current_count=1`, `unit_current_count=1`, `pair_current_count=1`, `qa_marker_count=1`, `today_future_routes=0`, `historical_scheduled_routes_unchanged_total=45`, `t2_loads_total=0`, `t2_duties_total=0`.

La vigencia dejará de aplicar al cambiar `CURRENT_DATE` del servidor PostgreSQL al 22/11/2026. **La fila continuará existiendo hasta ser borrada explícitamente**. No se debe inferir que expirar equivale a limpiar.

**Consideración de auditoría:** la consulta SQL técnica no crea una sesión `auth.uid()` de un usuario final; el trigger asigna `created_by` desde `auth.uid()`, que puede quedar nulo. La autorización y el identificador exacto se documentan aquí.

## Limpieza posterior — NO EJECUTAR ANTES DE CERRAR QA

Tras completar o cancelar las pruebas, verificar que el registro siga identificado por la misma pareja, marcador, ID y fecha. No ejecutar limpiezas globales ni tocar las filas históricas. Ejemplo de limpieza **selectiva**:

```sql
DELETE FROM public.driver_fleet_assignments a
USING public.drivers d, public.fleet_units f
WHERE a.id = 'e2b1c182-ac96-4055-97db-4ada6cb12c06'::uuid
  AND a.driver_id = d.id AND d.code = 'DRV-030'
  AND a.fleet_unit_id = f.id AND f.code = 'UNT-016'
  AND a.observations = 'QA-DB02N-TEMP-20261121-DRV030-UNT016'
  AND a.start_date = DATE '2026-11-21'
  AND a.end_date = DATE '2026-11-21'
RETURNING a.id;
```

**Antes de ejecutar limpieza** confirmar que ningún proceso QA o referencia funcional depende de esa fila. Luego ejecutar `SELECT count(*)` por el ID y marcador y confirmar cero filas. Si las guardas ya no coinciden, detenerse y revisar; no ampliar condiciones a ciegas.

## Próximo gate

La asignación temporal habilita la condición de catálogo/fecha para el Chofer **durante su vigencia**, pero no añade deber operativo `CHOFER` ni grants privados. La concurrencia simultánea real, idempotencia bajo carrera, herencia C-001→C-002, revocación y limpieza de fixtures T2 permanecen **PENDING**. No integrar frontend ni desplegar en Hostinger por este solo resultado.

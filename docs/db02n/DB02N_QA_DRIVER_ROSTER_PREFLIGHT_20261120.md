# DB-02-N — Preflight de concurrencia y dependencia de Chofer QA

**Fecha:** 2026-11-20 (America/Lima).  
**Proyecto:** Supabase actual compartido `tvwjtuotawpamkgtiote`.

## Comprobaciones realizadas

- El responsable TI ejecutó `scripts/qa/t2PermissionsRemote.qa.mjs` con dos sesiones Auth reales. Resultado **6/6 PASS**, documentado en `DB02N_REAL_JWT_QA_PASS_20261120.md`.
- Inspección de solo lectura de `auth.users`, `public.profiles`, `public.drivers`, `public.driver_fleet_assignments` y `public.fleet_units` para las **dos cuentas QA ya autorizadas**:
  - Administrador QA: `profiles.role = administrator`, `is_active=true`.
  - Chofer QA: `profiles.role = driver`, `is_active=true`, pero **no existe ficha vinculada mediante `drivers.profile_id`** (`driver_catalog_rows=0`), por tanto `current_active_truck_assignments=0`.
- No se alteraron usuarios, perfiles, flota, conductores ni asignaciones. Ninguna migración adicional aplicada en este preflight.

## Efecto en el QA

La función `t2.private_subject_eligible` requiere cuenta activa, duty `CHOFER`, carga asignada a la misma identidad, y exactamente un registro de conductor activo y asignación vigente para el camión. El candidato QA cumple el rol de perfil, pero actualmente **no puede ser habilitado para herencia C-001→C-002 sin establecer un vínculo y asignación de prueba válida**.

**No** modificar flota, asignaciones reales ni Auth solo para hacer pasar un test. Esto podría impactar módulos de producción, pues el Supabase es compartido.

## Vía de desbloqueo recomendada

1. TI identifica si ya existe una **ficha de conductor QA** y unidad camión QA activa que no participen de ninguna operación real, o un Chofer QA alternativo con ficha y asignación vigente (y acceso autorizado a su sesión).
2. Si no existe, revisar con TI una creación **segregada** y temporal de la ficha QA/camión QA/asignación en el catálogo público, con alcance, comprobaciones de inexistencia de usos reales, aprobación explícita y plan de limpieza de referencias. No aplicar sin aprobación.
3. Una vez elegible el Chofer QA, preparar fixtures privados T2 con IDs inequívocos, pruebas HTTP de mutación y runner con dos solicitudes simultáneas independientes, más comprobación de exclusión mutua y limpieza.
4. Concurrencia de herencia/revocación, P01/P02 y frontend continúan **NO GO** hasta pruebas verificadas.

## Nota

Un 6/6 JWT PASS solamente cubre pruebas de seguridad y autorización de lectura/denegación; **no valida permisos positivos de herencia, creación de cargas ni escrituras simultáneas**.

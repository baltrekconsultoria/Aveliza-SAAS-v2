# DB-02-A | Plan de verificación estructural (sin cliente)

**Fecha:** 2026-11-20. **Estado:** Plan y automatización CI.  
**Objetivo:** demostrar que el diseño SQL guardado no modifica Supabase real, que en un PostgreSQL 17 **desechable** compila y que no concede permisos efectivos a `anon` o `authenticated`.

## Pruebas automáticas de GitHub Actions

Workflow: [t2-db02a-isolated.yml](../../.github/workflows/t2-db02a-isolated.yml). Rama: `feat/phase2-t2-db02a-sql-design-guarded`.

| ID | Prueba | Resultado esperado |
|---|---|---|
| CI-01 | Node.js inspecciona SQL original | Fusible `DO RAISE EXCEPTION`, `BEGIN` y `ROLLBACK` presentes |
| CI-02 | Inventario de `CREATE TABLE` | Exactamente 11 tablas en `t2`; ninguna tabla T1 alterada |
| CI-03 | Controles de seguridad estáticos | 11 `ENABLE RLS`, 11 `FORCE RLS`; sin GRANT, POLICY, funciones o inserciones |
| CI-04 | Crear PostgreSQL 17 de servicio (datos simulados) | Usuario postgres QA, roles `anon/authenticated` simulados, 3 tablas maestras stub |
| CI-05 | Compilar DDL dentro de servicio QA descartable | Sin errores de sintaxis, FKs válidas frente a stubs |
| CI-06 | Asserts en `pg_class` / `pg_policies` | 11 tablas protegidas, 0 policies |
| CI-07 | `has_schema_privilege` / `has_table_privilege` | `anon` y `authenticated` sin acceso a `t2` |
| CI-08 | Smoke con inserts ficticios | Insertar carga + Fijo/móvil + movimiento + línea de 20 jabas; rechazo de cantidad negativa |
| CI-09 | CONTROL de auditoría | Un CONTROL vinculado no crea una fila adicional en movimientos |
| CI-10 | Revisión de diffs | Solo docs, tools y workflow en rama, sin archivos `supabase/migrations` ni frontend |

**Nota:** las pruebas del servicio PostgreSQL corren como superusuario del contenedor *solo* para validar estructura y constraints. No prueban que una política RLS real permita operaciones por usuario ni la autorización del Auxiliar. Es esencial no declarar «RLS autorizacional PASS» por este smoke.

## Prohibiciones

- **NO ejecutar el SQL original en Supabase**, ni en producción ni en staging hasta obtener aprobación explícita. El fusible se diseñó para fallar seguro.
- No pasar credenciales reales a CI; el workflow tiene un servicio `postgres:17` local del runner y contraseña de prueba sin privilegios externos.
- No ejecutar `isolated-postgres-smoke.sql` en el proyecto cliente, pues inserta datos ficticios e invoca operaciones DDL previas.
- No confundir las relaciones del diseño con saldos/transacciones garantizadas.

## Revisión antes de futura migración real

1. Validar catálogo de ubicaciones (Fijo, T1, carga, clientes), modelo de ventas SharePoint, producto/condición/unidad y granularidad real del saldo.
2. Definir actor de transferencia, mapeo del Auxiliar a cuentas existentes, correcciones/anulaciones y responsables que certifican el retorno.
3. Definir el plan de seguridad RLS/POLICY real, transacciones de saldo y eventos confirmados; no `TO authenticated` sin predicado.
4. Validar calidad de balanza de HW04 y conector HW05 si se desea capturar pesos reales.
5. Preparar entorno aislado aprobado y supervisado; revisar costos y acceso. Allí crear una migración nueva mediante la CLI disponible (`supabase migration new` tras consultar `--help`).
6. Al finalizar, comparar migraciones, ejecutar asesores de Supabase y probar con cuentas QA de cada rol antes de un despliegue.

## Alcance del PASS

- **PASS estático:** se puede afirmar con el lint.
- **PASS estructural aislado:** solo si GitHub Actions finaliza con `success`.
- **PASS Windows/HW/Hostinger/Supabase real:** **NO realizado** y fuera de alcance.

Resultado exigido para cerrar DB-02-A: CI completada y sin cambios sobre `development` ni Supabase real.

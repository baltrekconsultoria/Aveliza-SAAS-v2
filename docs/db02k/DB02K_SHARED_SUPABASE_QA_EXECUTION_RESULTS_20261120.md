# DB-02-K | Resultado de QA privada en el proyecto Supabase conectado

**Fecha:** 2026-11-20 (Perú).  
**Proyecto utilizado:** `tvwjtuotawpamkgtiote`. **NO se creó otro proyecto Supabase ni development branch.**  
**Alcance:** pruebas P06 con esquema aislado **lógicamente**, aunque comparte la **misma base operativa**. No es staging independiente y no debe presentarse como tal.

## Evidencia de ejecución

1. Validación en CI PostgreSQL 17 descartable: [GitHub Actions #44834773397](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44834773397), **SUCCESS**. El primer run fallido antes de corregir la emulación de roles Supabase y el stdin de Docker fue #44834750389 y fue reemplazado por el run exitoso.
2. SQL [`DB02K_PRIVATE_SCHEMA_QA_SQL_REVIEW_FIRST.sql`](DB02K_PRIVATE_SCHEMA_QA_SQL_REVIEW_FIRST.sql) aplicado mediante conector Supabase al proyecto elegido, **sin ejecutar sobre tablas public/auth/storage**. Completó sin error.
3. Verificación de metadatos PostgreSQL en el proyecto compartido:
   - Esquema `t2_p06_qa` con **cinco tablas**.
   - **Cinco** tablas con `relrowsecurity = true` y `relforcerowsecurity = true`.
   - **Cero** políticas de RLS creadas para dichas tablas.
   - **Cero** funciones `SECURITY DEFINER`.
   - **Cero** funciones invocables por `anon` o `authenticated`.
4. Prueba [`verify-private-p06-schema.sql`](../../tools/db02k/verify-private-p06-schema.sql) ejecutada también contra el proyecto conectado con datos sintéticos dentro de `BEGIN` / `ROLLBACK`. Comprobaciones: herencia de permisos de Chofer para C-002 y C-003, idempotencia al repetir la misma creación, denegación de segundo sucesor conflictivo, restricción de autorización de salida, revocación `LOAD_ONLY` / `SUBTREE`, auditoría de copias y revocaciones.
5. **Consulta de verificación posterior en base real**, ejecutada tras el script de prueba:
   - `t2_p06_qa.principals`: **0 filas**.
   - `t2_p06_qa.assignments`: **0 filas**.
   - `t2_p06_qa.loads`: **0 filas**.
   - `t2_p06_qa.action_grants`: **0 filas**.
   - `t2_p06_qa.audit_events`: **0 filas**.

## Qué quedó físicamente en Supabase

Permanecen únicamente el **esquema privado de QA**, sus cinco tablas vacías y tres funciones de prueba con `SECURITY INVOKER`. No se ejecutó migración de negocio para `t2`, no se añadieron roles, RLS de usuarios, endpoints ni operaciones de despacho.

Las funciones existentes de QA **no son seguras como API abierta** por sí mismas: se crearon cerradas a los roles del frontend y no usan identidad `auth.uid()` ni validaciones del flujo de camión vacío/saldos. Su función es probar el contrato SQL con un administrador de BD; **NO autorizarlas a `authenticated`, `anon` o `service_role` ni conectarlas al frontend**.

## Riesgo aceptado y límites restantes

- Los dos dominios usan potencialmente el mismo proyecto: **no hay aislamiento físico de datos o disponibilidad**. Un cambio administrativo SQL podría afectar a ambas aplicaciones.
- Plan **Free** observado; no se verificó un backup/restore exportado. El cambio a Pro **previsto** el 23/11/2026 no significa que ya exista respaldo.
- Pendientes: TI define bootstrap de gestores y Auxiliar, decisión de revocación global, concurrencia de sesiones/revocación, backup y migración real; negocio cierra condiciones y casos excepcionales.
- No se ejecutaron pruebas de JWT/RLS reales con usuarios finales. `P06`, `P10` y gates de producción siguen OPEN.
- Decisión del usuario **descarta crear otro proyecto staging por ahora**; se reemplaza por ruta de **desarrollo aislado a nivel de esquema dentro del mismo proyecto**, sin presentar ese espacio como entorno separado. Los gates del plan anterior deben reevaluarse bajo una política de cambio a base compartida.

## Próximo paso seguro

Solicitar revisión TI/Seguridad del [contrato DB-02-J](../db02j/DB02J_P06_PERMISSIONS_INHERITANCE_REVOCATION_TECH_CONTRACT.md), obtener copia de seguridad verificable y aprobar despliegue real, en fases. El esquema QA existente sirve solo para pruebas de algoritmo; **no desplegar aún el módulo operativo T2**. Para limpiar este esquema, inspeccionar dependencias y obtener autorización previa; no borrar automáticamente.

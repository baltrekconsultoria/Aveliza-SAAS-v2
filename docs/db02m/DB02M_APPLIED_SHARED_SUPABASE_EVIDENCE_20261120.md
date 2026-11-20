# DB-02-M — Ejecución de base privada T2 en Supabase compartido

Fecha de ejecución: 2026-11-20 (Perú)  
Proyecto único: `tvwjtuotawpamkgtiote`  
Autorización del responsable TI: **omitir el respaldo previo** y aplicar migración al Supabase existente, manteniendo dominio de pruebas separado del entorno visible a usuarios. **Esto eleva el riesgo de recuperación de datos y no significa que el entorno esté aislado a nivel de BD.**

## Cambios reales ejecutados

Migración remota aplicada satisfactoriamente: `20261120234559_t2_private_permissions_foundation_db02m`.  
Archivo fuente GitHub: `supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql`.  
Commit de versionado: `b68bd06f2019029caa1cde8e2b744f578ff7043a`.

El esquema `t2` se creó con cinco tablas: `loads`, `operational_duties`, `action_grants`, `permission_operations`, `permission_audit_events`. No se modificaron los datos o DDL de `public`, `auth` ni el esquema de QA `t2_p06_qa`. No se insertaron filas.

## Evidencia de verificación PostgreSQL remota

- Las cinco tablas existen y las cinco reportan `relrowsecurity=true` y `relforcerowsecurity=true`.
- Cada tabla tiene **cero políticas RLS** (deny-by-default).
- `has_table_privilege` indica `false` para SELECT con `anon`, `authenticated` y `service_role` en las cinco tablas.
- Conteo de filas = **0** en las cinco tablas.
- Cantidad de funciones PostgreSQL en el esquema `t2`: **0**. Ninguna RPC o función privilegiada T2 queda expuesta.
- La entrada `20261120234559` figura en `supabase_migrations.schema_migrations`.

## Alcance NO implementado

- No hay APIs/Edge Functions habilitadas, ni tests con JWT real, ni grants reales.
- Herencia C-001→C-002, revocaciones `LOAD_ONLY`/`SUBTREE`, asignación de Auxiliar, auditoría inmutable, autorización de salida, consistencia de stock, validación de camión/chofer y operación transaccional siguen pendientes. Las restricciones SQL creadas no sustituyen esas reglas.
- `t2.loads` es un identificador estructural mínimo; su creación no certifica retorno ni permite salida.
- No se creó ni configuró dominio de pruebas Hostinger: ya existe separación de frontend gestionada por TI; confirmar su configuración antes de activación.
- No se generó ZIP para Hostinger: no existe cambio de frontend en este corte.
- No se ejecutó respaldo ni ensayo de restauración, por instrucción explícita de TI; el riesgo sigue abierto.

## Próximas puertas de control

1. Revisar SQL en PR, constraints adicionales y procedimiento transaccional para `load.create_next` con comprobación física real; reconciliar con gates P01/P02.
2. Incorporar API/Edge Function con JWT verificado, cuenta activa, rol/duty/grant y auditoría en cada solicitud. No usar identidad proporcionada por frontend.
3. Ejecutar pruebas con identidades sintéticas bajo backend real, rechazo a usuarios ajenos y concurrencia; no autorizar usuarios operativos hasta QA PASS.
4. Desplegar dominio de pruebas manualmente cuando exista un frontend; **dominio distinto no implica base aislada**.
5. En cuanto sea viable, realizar respaldo independiente, aunque su ausencia fue aceptada para este incremento.

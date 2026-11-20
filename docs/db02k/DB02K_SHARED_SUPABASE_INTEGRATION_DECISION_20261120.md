# DB-02-K — Cambio autorizado: pruebas T2 en el proyecto Supabase conectado

**Fecha:** 2026-11-20 (Perú).  
**Decisión del interlocutor:** «No creemos un proyecto staging diferente... usemos el que está actualmente... la misma base de datos, pero en otro dominio». También indica permanecer por ahora en **Free** y planear cambiar a Pro el **lunes 2026-11-23** (cambio futuro, no ejecutado).  
**Proyecto conectado:** `tvwjtuotawpamkgtiote`, actualmente `ACTIVE_HEALTHY`; PostgreSQL 17; organización Free `eyvqfsgryeadoscsuptj`.  
**Estatus:** se autoriza *usar ese proyecto* como punto de integración; **no se autoriza crear un proyecto ni branch adicional**. Es **la misma base** que contiene cuentas/perfiles, productos, compras y rutas operativas, aunque el frontend de pruebas use otro dominio.

## A. Cambio arquitectónico importante

- La diferencia de dominio web **no proporciona aislamiento de datos o DDL**. Ambos dominios usan el mismo cluster si su `SUPABASE_URL` coincide.
- Se **sustituye** el planteamiento DB02-J de crear un nuevo proyecto staging. Ya no solicitaremos costo ni autorización para otro proyecto en este incremento.
- El proyecto compartido tiene riesgos de producción. Todos los cambios de estructura deben tratarse como **cambios en base operativa**, con validación previa, backups de usuario, registro de DDL, posibilidad de reversión y sin exposición a usuarios operativos.
- La cuenta Free **no recibe backups automáticos diarios** incluidos en Pro; Supabase recomienda exportación propia: [Backups](https://supabase.com/docs/guides/platform/backups). No afirmar que existe backup restaurable hasta verlo; subida a Pro programada no es evidencia de backup presente.
- El equipo todavía debe comprobar que el dominio de QA y el dominio operativo **apuntan realmente** al mismo `project_ref` en su configuración de despliegue. No publicar `SUPABASE_SERVICE_ROLE` ni contraseñas para demostrarlo.

## B. Primer paso seguro de implementación, sin alterar tablas operativas

El código de [`DB02K_PRIVATE_SCHEMA_QA_SQL_REVIEW_FIRST.sql`](DB02K_PRIVATE_SCHEMA_QA_SQL_REVIEW_FIRST.sql) define un esquema privado **`t2_p06_qa`**, cuya función es probar P06 en el PostgreSQL 17 del proyecto conectado:

- **Solo tablas nuevas** `principals`, `assignments`, `loads`, `action_grants`, `audit_events` dentro de `t2_p06_qa`.
- **No** contiene FK ni trigger sobre `public`, `auth`, `storage` ni tablas T2 productivas; perfiles, choferes, flota, IDs de carga y pruebas son completamente **sintéticos**.
- No se añade ese esquema a la Data API ni se crean funciones en `public`. `RLS ENABLE + FORCE` en las cinco tablas, **sin políticas** y con `REVOKE ALL` para `PUBLIC`, `anon`, `authenticated`, `service_role`.
- Funciones de QA `SECURITY INVOKER` y sin permisos `EXECUTE` públicos: `qa_create_next_and_inherit`, `qa_revoke` y `qa_can_execute`.
- La transacción `qa_create_next_and_inherit` reproduce **solo** la herencia de permisos del Chofer del mismo camión; **no implementa** negocio de creación de carga ni autorización de salida (gates de retorno, saldo/certificado y revisión no cubiertos).
- `qa_revoke` prueba dos **modos técnicos propuestos** (LOAD_ONLY/SUBTREE), cuya semántica aún debe aprobar TI/Funcional; no son RPC productivas.
- Las pruebas ficticias se ejecutan **entre BEGIN y ROLLBACK**. El esquema puede persistir vacío para comprobaciones posteriores, sin inventar usuarios operativos.

**Seguridad:** Postgres `postgres` es una identidad administrativa y puede saltar RLS por privilegio de rol; las pruebas desde conexión administrativa **NO prueban JWT/RLS de un usuario real**. Si no existe backup confiable, no habilitar T2 para usuarios reales ni migraciones de negocio hasta contar con estrategia de rollback.

## C. Estado por etapas

| Etapa | Requisito | Criterio de salida |
|---|---|---|
| K0 | Verificar `project_ref`, esquema actual, plan Free y que QA está en otro dominio pero misma DB | Evidencia de metadatos, sin escribir datos |
| K1 | PostgreSQL 17 desechable con el SQL privado y la suite de prueba | PASS; ningún `src/` ni migración real |
| K2 | Aplicar **solo** el nuevo esquema privado `t2_p06_qa` al proyecto compartido si pasa QA | Permisos cerrados y prueba de que no altera `public` |
| K3 | Ejecutar pruebas sintéticas transaccionales, con `ROLLBACK` | Sin datos de ensayo persistentes, sin roles expuestos |
| K4 | Aprobar bootstrap de administradores, función Auxiliar, política de revocación, backup y RLS | Firma TI/Funcional y evidencia |
| K5 | Migración **real** T2, Auth/RLS y prueba E2E de UI en segundo dominio | Solo después de K4 y demás gates de negocio |

**La autorización para usar el proyecto compartido NO cierra automáticamente P01, P06 ni P10**, ni significa que ya estén implementadas pantallas o seguridad T2. La segunda URL es solo otra aplicación, no una barrera de seguridad.

## D. Reversión de la etapa K2

El esquema de QA está diseñado para no depender de otros objetos. **No ejecutar borrado automáticamente**. Antes de retirarlo, TI debe comprobar su lista actual de objetos, que no contiene nuevas dependencias, que no hay referencias desde otros módulos y que no hay datos que se deban conservar. La eliminación con `DROP SCHEMA t2_p06_qa CASCADE` solo puede hacerse con autorización explícita y alcance comprobado; no incluida en este despliegue.

## E. Riesgos que permanecen

1. **Backup Free no verificado:** no existe evidencia de una copia de seguridad reciente y restaurable. La operación de las tablas de producción debe mantenerse inalterada.
2. **Faltan gates de negocio:** catálogo de condiciones, kg/mermas, historial/correcciones.
3. **P06 incompleto:** mapeo de cuentas y función Auxiliar, bootstrap de gestores, modo de revocación de permiso ancestral, autorización en servidor, RLS/JWT con sesiones reales.
4. **Dos dominios sobre misma BD:** cualquier apertura accidental de tabla/función T2 podría afectar ambas versiones. Diseñar rollout habilitado por feature flag/contrato backend, con permisos deny-by-default.
5. **Plan Pro futuro:** el cambio de plan es decisión del cliente y no se ejecuta ni presume activado.

**Regla operativa para próximos pasos:** conservar el uso de Supabase conectado; primero esquema QA privado, después revisión TI y respaldo; **no** migrar seguridad productiva o usuarios reales sin los gates aplicables.

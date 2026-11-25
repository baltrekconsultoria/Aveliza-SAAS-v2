# DB-02-L / P06 — Decisiones TI ratificadas

**Fecha:** 2026-11-20 (America/Lima)  
**Fuente:** confirmación explícita del responsable TI en conversación de continuidad.  
**Estado:** decisiones de diseño cerradas; **NO autoriza DDL operativo**, cambios en datos reales ni despliegue.  
**Destino:** Supabase existente `tvwjtuotawpamkgtiote`, sin nuevo proyecto ni branch de Supabase.

| Código | Respuesta aprobada | Regla implementable |
|---|---|---|
| Q1 | A | Duty `AUXILIAR` concedido a cuenta existente autorizada, sin cambiar `public.app_role`. Requiere asignación explícita de TI y cuenta activa. |
| Q2 | A | Todos los administradores activos (`profiles.role='administrator'` y `is_active=true`) pueden gestionar permisos T2. |
| Q3 | C | Revocación con selección explícita de `LOAD_ONLY` o `SUBTREE`; mostrar alcance/cargas afectadas antes de confirmar. No revocar grants manuales independientes en cascada. Para `SUBTREE`, impedir herencias futuras originadas en el derecho revocado. |
| Q4 | A | Si cambia Chofer, no heredar al anterior; conceder permisos al nuevo solo por asignación administrativa expresa. |
| Q5 | A | Grant vigente mientras se cumplan condiciones de identidad/roster/carga y no sea revocado. `expires_at` opcional; al heredar, no ampliar fecha de expiración. |
| Q6 | A | Solo Auxiliar autorizado crea formalmente C-002; salida aprobada en acto separado por Auxiliar con grant correspondiente. |
| Q7 | A | Backend/Edge Function valida sesión JWT real y autorización actual en BD, y ejecuta operaciones SQL privadas transaccionales. Nunca confiar en datos de identidad/rol enviados por frontend ni en RLS si backend usa una credencial que la omite. |
| Q8 | B | Aún no existe respaldo restaurable demostrado; obtener exportación, verificar restauración y establecer ventana/rollback **antes de DDL operativo**. |

## Invariantes de P06

- Un mismo Chofer autorizado en C-001 del mismo camión hereda únicamente grants operativos vigentes `transfer.record` y `empty.record` al crearse C-002. Nunca `departure.approve`, `return.release` o `permissions.manage`.
- Revocación efectiva se comprueba en BD en cada operación sensible, incluso ante JWT todavía válido.
- No crear roles `app_role` nuevos; no modificar `public.profiles`, Auth, `public.drivers` ni políticas existentes para lograr T2.
- `t2_p06_qa` sigue privado y aislado. No renombrarlo ni reutilizar sus identidades sintéticas como tablas operativas.
- No exponer `t2` en PostgREST ni conceder acceso directo a tablas de grants/auditoría desde navegador.
- El diseño de `t2.loads` y sus condiciones de creación debe revisarse/aprobarse antes de implantar tablas que lo referencien.

## Siguiente incremento DB-02-M: preparación segura

1. Preparar migración operativa versionada de `t2` **sin aplicarla** hasta el gate de backup; resolver dependencias de `loads` y modelo de permisos antes de ejecutar.
2. Validar en PostgreSQL descartable con datos sintéticos: constraints, concesión, expiración, herencia, revocación `LOAD_ONLY`/`SUBTREE`, concurrencia e idempotencia.
3. Preparar Edge Functions con comprobaciones de identidad activa, grants y roster, sin despliegue anticipado.
4. Validar respaldo restaurable/ensayo de recuperación y aprobación de ventana de cambio del proyecto actual.
5. Tras gates, ejecutar migración en el mismo proyecto, probar RLS/JWT y registrar evidencias, manteniendo frontend T2 detrás de feature flag.
6. Solo después de QA y aprobación funcional, generar build de frontend y ZIP para despliegue manual en Hostinger.

## Gate de liberación

**P06 diseño TI: cerrado (Q1–Q7).**  
**P06 implementación/QA real: abierto.**  
**P07/P08 respaldo y recuperación: abierto (Q8=B).**  
**P01 catálogo y casos operativos: abierto.**

Ninguna respuesta de este documento acredita que la migración se ejecutó o que el sistema está listo para producción.

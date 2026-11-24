# Acta TI · INT-04 A1 — Aprobación de ventana y riesgo acotado

**Fecha:** 24 de noviembre de 2026 (America/Lima).  
**Proyecto único:** Supabase `tvwjtuotawpamkgtiote`, compartido entre T1 y T2.  
**Rama de integración:** `qa/f2-t2-a1-integrated-20261124`.  
**Origen de autorización:** responsable TI que dirige este hilo: «autoriza A1 sobre el Supabase compartido. Cierra primero la integración de las ramas y la aprobación TI de la ventana de riesgo».

## Alcance expresamente autorizado

**A1 = schema only.** Después de concluir la integración QA, validación PostgreSQL descartable, auditoría y preflight remoto:
1. Registrar de forma no destructiva la corrección G1 DB02-N (las tres funciones ya están en el hash definitivo; el SQL es NO-OP semántico en remoto).
2. Crear exactamente **nueve tablas privadas nuevas** `t2.inventory_*`, índices, FKs, CHECKs y RLS ENABLE + FORCE, sin políticas ni permisos de Data API.
3. Cero filas iniciales; no crear `private_inventory_command` ni otro comando mutante, no activar Edge, no habilitar UI, no importar SharePoint ni datos de compra, no modificar objetos `public`/T1 ni los seis objetos T2 existentes.
4. Ejecutar postflight de metadatos y cantidad de filas; registrar versiones/hashes, CI, condiciones de seguridad y hallazgos.

**Exclusiones:** A2 canary, A3 transacciones sintéticas y A4 producción real no están autorizados por este mensaje. SharePoint permanece en [backlog #41](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/issues/41).

## Ventana y limitación de recuperación

Se registra aprobación TI de **ejecución supervisada inmediata en esta sesión**, sin inventar una hora pactada ni una duración contractual. Ventana efectiva = sólo el intervalo entre preflight / migraciones A1 / postflight. No hay constancia de copia restaurable, PITR ni prueba de restauración: **no declarar backup verificado**.

La aceptación TI cubre el **riesgo residual estrictamente acotado a objetos nuevos sin datos**, con DDL en transacción y `lock_timeout=5s` / `statement_timeout=30s`. No equivale a una exención general de respaldo para otras etapas o para pérdida de T1. El riesgo no se elimina: bloqueos breves en catálogo, fallo parcial externo, divergencia de versión de migración, infraestructura compartida y dificultad de recuperación sin respaldo.

**Contingencia A1:** deshabilitar cualquier activación posterior; si hay necesidad explícita de revertir, inspeccionar dependencia y comprobar cero filas en las nueve tablas, y solo entonces usar `docs/int04/INT04_A1_ROLLBACK_REVIEW.sql` mediante un **nuevo cambio autorizado**, nunca DROP CASCADE ni rollback ciego. Si existe dato real o dependencia de otro componente: STOP y preservar auditoría.

## Gates de ejecución y evidencia

- [x] Autorización TI explícita en la conversación para A1 únicamente.
- [x] SharePoint diferido a backlog #41 sin importaciones ni relaciones inferidas.
- [x] Seguridad de dependencias en rama QA: PR #42, cero `npm audit --omit=dev` y sin altas/críticas, suites PASS.
- [x] DB02-M/N preservados y G1 forward generado por CLI: PR #43, PostgreSQL descartable PASS.
- [x] INT04 SQL nueve tablas probado en PostgreSQL descartable: PR #39.
- [x] Historia local/remota reconciliada con rama de integración completa y CI del SQL A1 **exacto** PASS.
- [x] Preflight remoto inmediatamente antes del cambio (schema T2=6, inventory=0, funciones/hashes correctos, grants conservados).
- [x] Ejecutar solo A1, constatar versión(es) de migración registradas en remoto y documentar cualquier diferencia de numeración respecto a Git.
- [x] Postflight: 9 tablas nuevas, cero filas, 9 FORCE RLS, cero GRANTS web, cero función `private_inventory_command`, ningún cambio T1, permisos DB02N intactos.

**Aprobación del cambio:** TI (usuario autorizante) / alcance A1. **Evidencia de restauración física:** NO VERIFICADA. **Estado de cierre:** A1 PASS y postflight completo; evidencia detallada en `docs/f2/F2_T2_A1_ACTA_EJECUCION_20261124.md`. Versiones remotas `20261124181213` (G1) y `20261124181241` (A1). Sigue sin constancia de backup/restauración, y A2/A3/A4 NO autorizados.

# PERSIST-07.3B.3.3 — Conciliación del historial remoto

Corte de auditoría: 2026-11-26. Proyecto compartido: `tvwjtuotawpamkgtiote`.

## Evidencia
- Supabase MCP: 87 versiones aplicadas; development: 75; PR #55 antes de conciliación: 76.
- Fuente histórica: PR #53, commit `dd4a76cf766d20a653bafd26fdb6e34164272bdc`.
- Base del corte integrado: PR #55, commit `181267a9644b17557187d7014e4a7c3d6c0d9ac6`.
- Las 75 migraciones comunes tienen los mismos blobs Git en development y los dos cortes.
- Las 12 migraciones faltantes se compararon mediante SELECT contra `supabase_migrations.schema_migrations.statements` (un statement por versión): igualdad textual exacta 12/12, sin normalización.
- Se incorporan los blobs originales, sin reescribir SQL ni cambiar versiones, sin fusionar los cambios funcionales del PR #53.

| Migración histórica | Blob Git |
|---|---|
| `20261120234559_t2_private_permissions_foundation_db02m.sql` | `c2cc4da9dc72e4eaeab0ac6b58f7bcf28e85b92c` |
| `20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql` | `2c2399f4b75c110999a06a2b70d247ead9cb6da3` |
| `20261124181213_db02n_g1_forward_reconciliation.sql` | `1457c7ca1a98c4dd2cfe5ac38e317d599b2edc0e` |
| `20261124181241_t2_int04_a1_schema_only.sql` | `a092d05b42720ef895777f66a17304cc438883bd` |
| `20261125163601_persist06_cloud_qa_schema_only.sql` | `695d5be7fa2044dee57c780e2780143325fa4de3` |
| `20261125164740_persist06_cloud_read_roles.sql` | `e86cacb5c7495b0986b8f32ba1ee71b01e62e4a0` |
| `20261125170605_persist06_cloud_auth_bridge.sql` | `5d11dbd539eba536e659efd187b14bcb983591e2` |
| `20261125172327_persist06_cloud_write_core.sql` | `b574bd3da25a731fbfdaacde430c388d8dd1dcc2` |
| `20261125172341_persist06_cloud_write_gate.sql` | `5ecc85bf8d54f9cdd99e9976f200ee99ebbac7c2` |
| `20261125175650_persist06_cloud_r7_capabilities.sql` | `fd76a3c28261b1d21417cbb56219b8504e698719` |
| `20261125192240_persist06_cloud_evidence.sql` | `8ed4095c7b336a2f73579a21c01ded23e565d522` |
| `20261125225754_persist07_closed_rpc_install.sql` | `1fb32ecc559ca1b5f60fdd3fdbf6012f6223ba25` |

## Resultado esperado del corte
88 archivos de migración: 87 versiones ya registradas en el remoto y una candidata pendiente: `20261126205235_persist07_sales_order_replica.sql`. No ejecutar de nuevo las 12 históricas. No se ha comprobado igualdad textual de las 75 migraciones antiguas con sus statements remotos; sí coincidencia de nombre/versión y blobs entre los cortes Git.

## Gate de instalación
1. Verificar nuevamente inventario remoto, SHA del candidato, CI y permisos efectivos antes de instalar.
2. Validar con CLI vinculada al proyecto correcto: `supabase migration list --linked` y `supabase db push --dry-run`; el único candidato debe ser la migración de réplica. No se ejecutó dry-run conectado en este corte.
3. Resolver contrato de identidad SharePoint y mantener worker productivo desactivado. No cargar datos reales.
4. Mantener PR #55 en Draft; no fusionar ni aplicar DDL sin un GO explícito. No usar `migration repair`, no modificar manualmente el historial remoto, no desplegar Netlify. Respaldo omitido según instrucción previa.

Este commit concilia archivos históricos; no certifica reconstrucción completa desde cero, instalación alojada, ni activación operacional.

# DB-02-N · G4 - prueba SQL REAL de cascada en PostgreSQL descartable

**Corte:** 24/11/2026
**Resultado:** **PASS SQL real / HTTP-JWT remoto con 3 generaciones aún no probado**.
**GitHub Actions:** [run 45441877143](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45441877143), `success`. Complementario: [run 45441877808](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45441877808), `success` (sintaxis y estáticos).

## Procedimiento realmente ejecutado

1. Se inició un contenedor **PostgreSQL 17 desechable** dentro del job GitHub Actions, sin URLs ni secretos del Supabase compartido.
2. Se crearon únicamente los elementos mínimos `public.profiles`, flota, conductores y asignaciones necesarios para las dependencias T2; roles `anon`, `authenticated`, `service_role` sin acceso.
3. Se aplicaron **los archivos originales** del repositorio:
   - `supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql`
   - `supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql`
4. Se aplicó el parche G1 revisado `docs/db02n/DB02N_ROSTER_OPEN_ONLY_PATCH_REVIEW.sql` sobre **esa base descartable**, no en Supabase.
5. Se ejecutó `scripts/qa/db02nG4RealCascade.local.sql` con dos cadenas independientes de tres cargas, nueve grants y dos perfiles sintéticos, bajo `BEGIN;` y `ROLLBACK;`. El runner confirmó que **cargas, grants y eventos volvieron a cero** tras el rollback.

## Comportamientos comprobados por las funciones SQL reales

| Escenario | Resultado |
| --- | --- |
| `private_revoke_preview` de raíz + `SUBTREE` | 3 grants afectados |
| `private_permission_command` de raíz + `SUBTREE` | 3 grants revocados en una operación |
| Derechos `transfer.record` de raíz, hijo y nieto | 3 denegados después de revocar |
| Grants `empty.record` independientes en la misma cadena | 3 conservados y efectivos |
| Auditoría `REVOKED_SUBTREE` de la primera cadena | 3 eventos |
| Replay de `request_key` ganadora | Resultado idempotente, sin eventos extra |
| Intento nuevo con `expected_count` obsoleto | `T2_SCOPE_CHANGED` |
| `LOAD_ONLY` de una segunda raíz | Solo raíz revocada; hijo y nieto efectivos |
| `SUBTREE` desde hijo en segunda cadena | Hijo y nieto revocados |
| Auditoría de segundo tramo y recibos | 1 evento `REVOKED_LOAD`, 2 eventos adicionales `REVOKED_SUBTREE`, 3 recibos en total |
| Modo de revocación `NULL` | `T2_INVALID_MODE` |
| Preview de revocación desde perfil Chofer no administrador | `T2_FORBIDDEN` |
| Estado tras finalización | Cero registros de QA retenidos por `ROLLBACK`; contenedor destruido |

No fue una simulación `WITH RECURSIVE` aislada; se ejecutaron las **funciones T2 reales del repositorio** contra tablas PostgreSQL con datos sintéticos persistidos dentro de una transacción de prueba.

## Límite de alcance

Esta evidencia acredita **G4-PG / lógica transaccional y auditoría**. No acredita un ensayo HTTP/JWT conectado a la función Edge de Supabase en una cadena C-001→C-002→C-003 persistida: el entorno de Actions no ejecutó Supabase Auth/Edge ni inyectó JWT reales.

El G3 HTTP/JWT en el Supabase real **sí** acreditó revocación efectiva e idempotencia, pero solo sobre C-002 como hoja. Su extrapolación a tres generaciones es una **inferencia respaldada por SQL**, no una prueba integrada de tres generaciones.

## Estado DB-02-N tras G4

- G1: **PASS** funciones SQL y Edge v3 verificadas.
- G2: **PASS** concurrencia HTTP/JWT con 1 C-002, grants heredados, replay y SQL reconciliado.
- G3: **PASS** revocación JWT de 2 grants heredados de C-002, mismos JWT denegados, grants C-001 preservados y auditoría reconciliada.
- G4-PG: **PASS** cascada y `LOAD_ONLY` con descendientes, funciones SQL reales en base descartable.
- G4-HTTP/E2E: **PENDIENTE**, solo si se exige aceptación formal de cascada con JWT y tres generaciones conectadas.
- No se han restaurado permisos revocados de C-002; la carga permanece como evidencia de QA en Supabase.
- Ningún cambio nuevo en Supabase ni Netlify por G4.
- La cadena G3 usó la confirmación manual `BACKUP_VERIFIED_T2_QA` pero **no se aportó evidencia de backup o restauración**. No registrar ese texto como backup comprobado.
- La corrección G1 aplicada directamente al Supabase compartido todavía necesita reconciliación en historial de migraciones antes de futuros `db push`.

**Hito alcanzado:** lógica T2 de herencia/denegación/revocación validada; aún no es aprobación de persistencia completa del almacén, despacho o repartos ni de uso en producción.

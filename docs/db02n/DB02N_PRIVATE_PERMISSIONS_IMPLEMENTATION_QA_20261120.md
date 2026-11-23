# DB-02-N — P06 private permissions backend: implementation / evidence

**Fecha:** 2026-11-20 (Perú)  
**Proyecto de destino:** Supabase existente `tvwjtuotawpamkgtiote` (compartido).  
**Aprobación TI:** sin backup previo (excepción explícita del responsable); riesgo de restauración abierto.  
**Estado:** SQL remoto instalado y Edge Function ACTIVE; **QA estructural/transaccional PASS, QA HTTP/JWT real pendiente**.

## Entregables aplicados

- Migración `supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql`, registro remoto en `supabase_migrations`, commit `b6c2c58`.
- Edge Function `t2-permissions` **v1**, `verify_jwt=true`, commit `faa3526`. Fuentes: `supabase/functions/t2-permissions/index.ts`.
- Script sin mutaciones `scripts/qa/t2PermissionsRemote.qa.mjs`, commit `e48eacc`. Requiere credenciales QA reales configuradas en variables de entorno **privadas**. No crea usuarios ni altera registros.
- `t2.load_readiness` nueva tabla solo para atestación privada de conciliación/certificado: no existe endpoint para escribirla, está vacía, RLS forzado. **No convierte los gates funcionales P01/P02 en cerrados**.

## Contrato HTTP de la Edge Function

`POST /functions/v1/t2-permissions` con:
- `Authorization: Bearer <access_token_real>`, `apikey: <publishable_key>`
- `{ "operation": "duty.assign|duty.revoke|grant|revoke|load.create_next|permission.check|revoke.preview", "payload": {}, "request_key": "<uuid>" }`
- `request_key` obligatorio para mutaciones; no para operaciones read-only.
- Identidad real resuelta exclusivamente mediante `auth.getUser(token)` y reevaluación de `public.profiles.is_active` / rol / duty / grant vigente en BD.
- Un solo `SELECT t2.private_permission_command(...)` por mutación: atomicidad, advisory lock global T2 e idempotencia. Nunca exponemos RPCs `t2` a Data API.
- `revoke` exige `mode=LOAD_ONLY|SUBTREE`, `expected_count` obtenido de `revoke.preview`, y motivo no vacío. Un cambio concurrente de alcance se rechaza.
- CORS en navegador: `AVELIZA_T2_QA_ORIGINS` si existe; por defecto solo `http://localhost:3000`. No se ha certificado un hostname Hostinger para invocaciones desde navegador. El header Origin no constituye autenticación.

## Validaciones SQL reales ejecutadas y confirmadas

Todas las pruebas de comportamiento se ejecutaron contra el PostgreSQL remoto **con usuarios existentes elegidos mediante consultas dentro de SQL, sin sacar identificadores personales**, insertando cargas/permisos sintéticos únicamente en `BEGIN ... ROLLBACK`. Los recuentos finales de **las seis tablas T2 son 0**.

| Control | Resultado | Alcance |
|---|---|---|
| Consulta roles/ACL | PASS | 5 funciones privadas `SECURITY INVOKER`, ninguna ejecutable por `anon`, `authenticated` o `service_role` |
| Revisión RLS | PASS | 6 tablas con `ENABLE` y `FORCE RLS`, cero policies ALLOW, sin lectura directa authenticated |
| Cuenta Admin activa puede gestionar grants | PASS | Transacción real PG con perfil activo |
| Identidad inexistente no puede gestionar | PASS | Excepción T2_FORBIDDEN |
| Auxiliar duty + grant efectivo; revocación de duty niega inmediatamente | PASS | Sin depender de cambios de JWT |
| Grant idempotente (misma key+payload) y conflicto (misma key con payload distinto) | PASS | Reintento no crea otro grant |
| Revocación LOAD_ONLY y auditoría | PASS | El permiso queda inefectivo; auditoría de cambios |
| Mismo camión y chofer; C-001→C-002 hereda dos derechos de chofer | PASS | Solo transfer.record/empty.record; no departure.approve |
| No existe readiness del retorno | PASS — DENEGADO | create-next rechaza T2_READINESS_NOT_VERIFIED |
| SUBTREE desde C-001 revoca permiso en C-002; C-003 no lo recupera | PASS | Otro derecho operativo vigente sí permanece heredable |
| Estado de proyecto después de QA | PASS | 0 filas persistentes T2 |

## Gates no satisfechos

- **HTTP/JWT positivo real:** no se dispone de tokens/sesiones de Administrador/Chofer QA en los conectores; no se ejecutó el script con credenciales reales. Que Edge indique `ACTIVE` **no prueba** que Postgres sea accesible en ejecución ni que un usuario JWT esté autorizado.
- **Concurrencia real** de dos sesiones simultáneas y revocación/herencia: no ejecutada. Advisory lock y constraints son protecciones incorporadas, no sustituyen la prueba.
- **P01/P02:** conciliación del libro de movimientos, certificado físico verificable, condiciones de salida, auditoría de denegaciones persistente y reglas de almacén no integradas. `load_readiness` representa solo una atestación privada, nunca un cálculo del saldo.
- **UI/Hostinger:** sin cambios de frontend, sin ZIP y sin dominio QA CORS configurado explícitamente.
- **Backup:** omitido por instrucción TI. Recomendación de recuperación sigue vigente.

## Siguiente gate de QA real

Ejecutar desde una máquina TI con Node 22+, cuentas QA autorizadas y variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `T2_QA_ADMIN_EMAIL`, `T2_QA_ADMIN_PASSWORD`, `T2_QA_DRIVER_EMAIL`, `T2_QA_DRIVER_PASSWORD`:

```bash
node scripts/qa/t2PermissionsRemote.qa.mjs
```

El script falla por `INCOMPLETE` si faltan credenciales, y no las imprime. Las pruebas de mutación positiva con JWT deberán realizarse sobre cargas sintéticas aprobadas, nunca sobre una carga real. El responsable TI gestionará esos usuarios y credenciales fuera de GitHub y del chat.

**GO:** SQL/ACL + pruebas de transacción = PASS. Activación de flujo operacional real = NO GO. JWT completo/concurrencia = PENDING.

**Nota CI:** verificaciones Vercel de este commit informan fallo por `build-rate-limit` de Vercel, no evidencia de fallo SQL/Edge; no se realizó despliegue Vercel ni Hostinger.

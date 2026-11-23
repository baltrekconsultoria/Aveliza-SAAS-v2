# DB-02-N — Guía TI de desbloqueo manual (JWT / concurrencia)

**Fecha:** 2026-11-20 (America/Lima)  
**Owner:** TI Aveliza. **Supabase único:** `tvwjtuotawpamkgtiote`, compartido con los demás módulos.  
**PR de continuidad:** #30, rama `feat/phase2-t2-db02l-operational-permissions-rls-design`.  
**Estado de seguridad:** NO GO a integración frontend T2, aunque SQL y Edge Function estén desplegados. No se realizó respaldo por instrucción TI, con riesgo aceptado únicamente para incrementos anteriores.

## 1. Avance documentado y confirmado

- Migración estructural DB-02-M aplicada y versionada: `20261120234559_t2_private_permissions_foundation_db02m`.
- Migración operativa privada DB-02-N aplicada y versionada: `20261120234927_t2_p06_private_commands_inheritance_revocation_db02n`.
- `t2-permissions` Edge Function versión 1 aparece **ACTIVE**, `verify_jwt=true`, sin integración UI.
- Seis tablas privadas T2 con RLS habilitado y forzado, sin acceso directo a `anon`/`authenticated` y sin políticas permisivas.
- Pruebas SQL: administración con cuenta activa, denegación a actor inexistente, concesión/revocación y efecto inmediato, idem-potencia por `request_key`, herencia de derechos de Chofer C-001→C-002, `SUBTREE` y no resurrección en C-003: PASS.
- Pruebas adicionales de dos solicitudes: con misma clave ambas referenciaron el mismo C-002 y una devolvió `replayed=true`; con claves distintas solo hubo un C-002, segunda solicitud denegada con `T2_SUCCESSOR_ALREADY_EXISTS`: PASS de exclusividad funcional.
- Después de limpieza, `loads`, `operational_duties`, `action_grants`, `permission_audit_events`, `permission_operations` y `load_readiness` = 0 registros.
- **PENDIENTE:** JWT auténtico a través del endpoint HTTPS con cuenta Administrador y Chofer, además de multisesión realmente superpuesta y comprobada con conexiones independientes. `Promise.all` del conector por sí solo no prueba solapamiento.

## 2. Qué prepara TI (sin enviarlo al chat)

1. PC Windows con PowerShell, acceso GitHub autorizado a repositorio privado, Git y Node.js **22 o superior**, Internet HTTPS. No requiere Hostinger ni instalar un nuevo Supabase.
2. Dos cuentas **de pruebas** autorizadas en el proyecto Supabase actual, con email y contraseña que TI ya conoce: una con `public.profiles.role='administrator'`, otra con `role='driver'`; las dos `is_active=true`. **No usar ni restablecer contraseñas de personal operativo para QA.** Si no existen, detenerse y diseñar su alta segregada antes de crear usuarios en el Supabase compartido.
3. URL del proyecto y **publishable key** (no `service_role`, no `sb_secret_`, no cadena SQL), obtenidas de Supabase > Project Settings > API Keys.
4. Acceso local de prueba a la rama `feat/phase2-t2-db02l-operational-permissions-rls-design` o al script de esa rama. NO fusionar a `development` para hacer QA.
5. No publicar email, contraseña, access token, `.env`, connection string ni pantallazos con datos privados en GitHub, chat o logs públicos.

## 3. Procedimiento guiado por etapas

### Paso A — Preflight en PowerShell (sin tocar archivos ni BD)

Desde una carpeta del repositorio (o una copia temporal):

```powershell
node --version
git --version
git status --short
git branch --show-current
Test-Path .\scripts\qa\t2PermissionsRemote.qa.mjs
```

**Esperado:** Node v22+, Git disponible, archivos locales sin cambios ajenos que pudieran perderse. Si `Test-Path` da `False` o el script está en otra rama, hacer `git fetch origin` y abrir la rama del PR en un **worktree independiente**, sin hacer `git switch` sobre modificaciones locales. Pedir guía para ese caso antes de continuar.

### Paso B — Confirmar identidades QA sin exponer credenciales

TI confirma por interfaz de administración que existen las dos cuentas de prueba y que están activas. Es suficiente decir “Administrador QA listo / Chofer QA listo” sin revelar sus emails. No crear usuarios QA ni asignar flota desde SQL de producción sin procedimiento aprobado.

### Paso C — Cargar configuración y credenciales localmente

En una consola PowerShell **dentro del repositorio** y con el script disponible:

```powershell
$env:SUPABASE_URL = "https://tvwjtuotawpamkgtiote.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = Read-Host "Supabase publishable key (sb_publishable_)"
$qaAdmin = Get-Credential -Message "Credenciales de cuenta QA Administrador"
$qaDriver = Get-Credential -Message "Credenciales de cuenta QA Chofer"
$env:T2_QA_ADMIN_EMAIL = $qaAdmin.UserName
$env:T2_QA_ADMIN_PASSWORD = $qaAdmin.GetNetworkCredential().Password
$env:T2_QA_DRIVER_EMAIL = $qaDriver.UserName
$env:T2_QA_DRIVER_PASSWORD = $qaDriver.GetNetworkCredential().Password
```

`Get-Credential` solicita el secreto en un cuadro protegido; la variable de entorno temporal queda **solo en ese proceso de PowerShell** y procesos hijos. No guardar estos comandos con valores reales en archivos o GitHub. No habilitar logging HTTP detallado.

### Paso D — Ejecutar script HTTPS/JWT de solo lectura

```powershell
node .\scripts\qa\t2PermissionsRemote.qa.mjs
```

El script prueba ausencia de JWT, JWT malformado y, con ambas sesiones reales, ausencia de permisos sobre carga ajena y denegación de gestión al Chofer. **No crea ni modifica registros.**

Expectativa: `tests: 6, passed: true` (y seis resultados `passed: true`). Si hay `INCOMPLETE`, una de las cuentas no está configurada; si da `401` inesperado, verificar login/headers/configuración y detenerse. Si devuelve `SERVER_NOT_CONFIGURED`/5xx, revisar logs de la Edge Function sin compartir secretos; no abrir acceso SQL directamente como solución.

### Paso E — Limpiar variables y recopilar evidencia

```powershell
Remove-Item Env:\T2_QA_ADMIN_EMAIL,Env:\T2_QA_ADMIN_PASSWORD,Env:\T2_QA_DRIVER_EMAIL,Env:\T2_QA_DRIVER_PASSWORD -ErrorAction SilentlyContinue
Remove-Variable qaAdmin,qaDriver -ErrorAction SilentlyContinue
```

Enviar al chat **solo** el resultado de `tests`, `passed` y nombres de casos, ocultando emails/URLs privadas si aparecieran. No enviar salida de `getUser` ni tokens.

### Paso F — Concurrencia real y fixture QA, solo DESPUÉS de D=PASS

Se realizará acompañamiento TI para:

1. Crear **una carga sintética** con id inequívoco y un único Chofer QA habilitado, permisos de Auxiliar QA y `load.create_next`, con certificación/conciliación marcadas **explícitamente como fixture sintético** en T2. No alterar las tablas `public` ni usar cargas operativas existentes.
2. Implementar/ejecutar un runner HTTP con **dos solicitudes independientes simultáneas**, primera con misma clave/payload; segunda con claves diferentes. Capturar timestamps de ingreso/salida y, si es posible, `pg_stat_activity` y espera de locks.
3. Verificar una sola C-002 por raíz y dos grants heredados, idempotencia o denegación correcta; probar revocación concurrente con herencia sin permisos residuales.
4. Eliminar únicamente fixtures etiquetados de QA, en orden FK seguro, registrar `0` registros de prueba y documentar evidencia. **No ejecutar comandos de limpieza genéricos ni `TRUNCATE`** en el Supabase compartido.

**Importante:** el runner de concurrencia y el procedimiento de fixtures aún deben prepararse/validarse; no afirmar que la etapa F está desbloqueada solo con el script de lectura.

## 4. Criterio de GO hacia frontend de pruebas

- HTTP real con Admin y Chofer QA: PASS; errores con token ausente, inválido y rol inapropiado confirmados.
- Multisesión simultánea realmente observada, una sola carga sucesora, herencia/revocación consistente: PASS.
- Evidencia de limpieza QA y ausencia de cambios en `public`/Auth distintos de altas QA formalmente autorizadas.
- P01/P02 (ledger, saldo cero, certificado físico y reglas de salida) **siguen abiertos** para operación real; estos tests no autorizan movimientos reales.
- Aprobación TI de integrar **solo** frontend de pruebas y origen CORS exacto; dominio separado no aísla la base.
- No fusionar PR #30 ni entregar ZIP Hostinger mientras exista un bloqueo de seguridad no verificado.

## 5. Reporte mínimo que TI devuelve

```text
Node:
Git:
Rama actual:
Archivo QA presente (True/False):
QA Admin y Chofer disponibles (Sí/No, sin correos):
Script: tests=?, passed=? (solo cuando lo ejecutemos)
```

**Referencias:** `docs/db02n/DB02N_CONCURRENCY_AND_AUTH_QA_GATES_20261120.md` y `scripts/qa/t2PermissionsRemote.qa.mjs`.

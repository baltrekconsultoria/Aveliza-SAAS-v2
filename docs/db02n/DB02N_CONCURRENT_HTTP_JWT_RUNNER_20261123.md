# DB-02-N — Ejecutar la carrera HTTP/JWT de C-001 con dos request keys

**Fecha de preparación:** 2026-11-23 · **Estado:** RUNNER PREPARADO, PRUEBA REMOTA SIN EJECUTAR.  
**Proyecto:** Supabase compartido `tvwjtuotawpamkgtiote`. **No usar sobre cargas operativas.**

## 1. Qué se preparó

Archivo `scripts/qa/t2CreateNextConcurrency.qa.mjs`. Node.js 22+, sin dependencias npm. Protecciones:

- URL codificada al proyecto autorizado y carga raíz **exclusivamente** `10608e68-cd0d-4add-9979-44853e427d6d` (C-001 sintética).
- Perfil Chofer esperado de DRV-030, `4ec0ca59-7e5a-4750-aa71-104e6db8978f`.
- Requiere flag `--execute`, clave pública de Supabase y credenciales temporales del Administrador QA.
- Obtiene JWT real desde Supabase Auth; comprueba con `permission.check` su derecho `load.create_next` antes de modificar.
- Envía **dos solicitudes HTTP con claves aleatorias distintas** a la Edge Function `t2-permissions`, lanzadas antes de esperar ninguna respuesta; mide superposición de solicitudes *en vuelo* desde cliente.
- Espera **una HTTP 200 con C-002 y dos grants heredados**, y **una HTTP 409** con `T2_SUCCESSOR_ALREADY_EXISTS`.
- Reutiliza después la clave ganadora y verifica `replayed=true`, mismo C-002.
- Nunca registra contraseñas, publishable key ni JWT. La salida contiene IDs de request, claves de idempotencia y carga creada, para conciliación.
- La medición de intervalos HTTP **no prueba necesariamente** contención/espera de lock PostgreSQL. Esta última sigue siendo un gate aparte, salvo evidencia de observabilidad de backend.

## 2. Preflight de base ya confirmado

C-001 existe; exactamente cero sucesoras; el Administrador QA tenía `load.create_next=true`; la asignación DRV-030↔UNT-016 está vigente 23–24 de noviembre; los 3 grants y dos deberes vencen 25/11 a las 00:00 Lima. Si el preflight cambia o la fecha ya no está vigente: **NO EJECUTAR**.

## 3. Actualizar exclusivamente el worktree de QA (Windows PowerShell)

```powershell
cd "C:\Users\Alexis Casas\Documents\GitHub\Aveliza-SAAS-v2-DB02N-QA"
git status
git fetch origin
git merge --ff-only origin/feat/phase2-t2-db02l-operational-permissions-rls-design
Test-Path .\scripts\qa\t2CreateNextConcurrency.qa.mjs
node --check .\scripts\qa\t2CreateNextConcurrency.qa.mjs
```

Esperado `Test-Path=True`; no mezclar `development` ni instalar herramientas adicionales.

## 4. Ejecución JWT autorizada (PowerShell)

Introducir el secreto cuando lo solicite `Read-Host`, nunca en la línea de comandos ni chat. Estas variables son exclusivamente de la sesión:

```powershell
$env:SUPABASE_URL = "https://tvwjtuotawpamkgtiote.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = Read-Host "Publishable Key"
$env:T2_QA_ADMIN_EMAIL = "alexiscasas.contacto@gmail.com"
$secureAdmin = Read-Host "Contrasena Administrador QA" -AsSecureString
$env:T2_QA_ADMIN_PASSWORD = ([pscredential]::new($env:T2_QA_ADMIN_EMAIL,$secureAdmin)).GetNetworkCredential().Password
Remove-Variable secureAdmin -ErrorAction SilentlyContinue
node .\scripts\qa\t2CreateNextConcurrency.qa.mjs --execute
Remove-Item Env:\T2_QA_ADMIN_PASSWORD,Env:\T2_QA_ADMIN_EMAIL,Env:\SUPABASE_PUBLISHABLE_KEY,Env:\SUPABASE_URL -ErrorAction SilentlyContinue
```

**Ejecutar una sola vez.** Si hay `NETWORK_ERROR_OR_TIMEOUT` o un resultado `REVIEW_REQUIRED`, detenerse. Pudo existir una escritura válida antes de fallar la segunda llamada; no volver a lanzar dos solicitudes con claves nuevas sin conciliar primero en BD. Para garantizar limpieza de secretos incluso si la terminal se cierra, cerrar la sesión PowerShell una vez guardada la salida.

## 5. Salida y verificación

Entregar únicamente el JSON de resumen del runner. El operador QA/conector debe verificar luego en Supabase:

- Un C-002 para `previous_load_id=C-001`, `inherited_grants=2`, acciones `transfer.record` y `empty.record` con perfil de DRV-030, sin duplicados y con `creation_request_key` ganadora.
- Solo un `permission_operations` de `load.create_next` exitoso; ganador replay idempotente; otro `request_key` sin commit por 409.
- Dos `AUTO_INHERITED` y coherencia de referencias/grants.
- Evidencia de solapamiento HTTP. El lock PostgreSQL requiere trazas separadas para certificar solapamiento transaccional.

Pruebas adicionales necesarias: carrera con **misma clave simultánea** sobre otra raíz sintética aislada y carrera revocación/herencia. No afirmar GO completo por una única carrera distinta-key.

## 6. Limpieza posterior

No eliminar datos automáticamente al finalizar el runner: C-002 y sus grants/auditoría deben inspeccionarse. Referencia principal: `docs/db02n/DB02N_SYNTHETIC_C001_QA_FIXTURE_20261123.md`. Preparar limpieza selectiva en orden FK para todas las operaciones, eventos, grants y cargas del escenario; verificar cero filas. También está pendiente la asignación histórica QA del 21/11, documentada aparte.

**Seguridad:** No desplegar frontend, no ampliar RLS ni exponer `service_role`. Conservar PR #30 en borrador.

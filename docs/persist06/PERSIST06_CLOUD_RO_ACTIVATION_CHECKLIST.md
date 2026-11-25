# PERSIST-06C.3.3b | Gate de activación RO (25/11/2026)
Estado: HOLD para LOGIN, provisión, admisión y activación. No repetir checkpoints de código si el siguiente CI es PASS: cerrar las puertas TI enumeradas abajo. No habilitar RW.

## Evidencia disponible
SHA e5dd661a093158dd683851806e18ab2bc9f6869d; cuatro workflows SUCCESS. GitHub jobs hosted-edge-negative 139411135006 (push), 139411170034 (PR): 4/4 cada uno, las solicitudes read/write sin JWT o JWT inválido devuelven HTTP 401 real en Supabase. Artefacto RO source/frozen CI PASS. La función remota v1 HARD OFF sigue idéntica, verify_jwt true, 85 migraciones, 4 NOLOGIN, ambos controles OFF, 0 claves/bindings/admisiones/conexiones. No se acredita llamada con JWT válido, conexión SQL alojada o lock transitivo alojado (no devuelto en get_edge_function).

## Preparación técnica final
CI agrega bundle-ro.sh: Deno 2.5.6 bundle experimental con source package RO y lock congelado verificado; dos builds idénticos, grafo independiente sin npm/remote, prueba real HTTP local con caché nuevo, únicamente listener permitido, flags read/write ON con credenciales sintéticas RO, RW no accesible; read sin bearer 401, origen no permitido 403, write 404. Artefacto index.js y SHA-256, graph.json. Si falla, corregir candidato; no publicar antes de PASS. Un bundle sin dependencias externas permite acreditar el contenido exacto publicado por hash en vez de confiar en recuperación del deno.lock; no prueba todavía compatibilidad Edge alojada. Mantener versión v1 como rollback HARD OFF.

## TI: datos y evidencias necesarios
1. Respaldo restaurable acreditado: fecha/alcance, ubicación segura bajo TI, resultado de restauración de prueba en destino aislado. Si plan Free no ofrece el respaldo requerido, usar exportación protegida y restauración de prueba según https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore ; validar cobertura de Auth, esquema, datos, roles, storage y secretos (los metadatos/objetos Storage y secretos necesitan tratamiento separado). No copiar datos productivos a QA ni adjuntar el dump al chat o repositorio. La autorización anterior fue para instalación estructural OFF; no cubre LOGIN.
2. Cuenta QA existente o específica para pruebas: TI indica identificador de usuario Auth UUID, o autoriza creación de cuenta de prueba separada. No usar cuenta operativa T1 ni publicar email/token/password. Debe tener perfil vigente y admisión explícita; no asignar rol administrador productivo automáticamente.
3. Origen HTTPS exacto autorizado para la UI conectada (diferente de producción) y ventana inicio/fin en hora Lima, con responsable TI del cierre. Aprobar primero RO, no RW.
4. Obtener CA pública oficial y referencia pooler de sesión; provisión segura de contraseña y HMAC exclusivos RO fuera de chat/Git/CI. Confirmar forma de almacenar secretos y rollback, no compartir valores.

## Prueba inmediata de v1 sin LOGIN ni admisión
Una vez identificada la cuenta QA autorizada, desde una terminal privada con PowerShell 7 y la rama correcta:
```powershell
git switch feat/f2-t2-persistence-foundation-20261125
git pull --ff-only
pwsh -NoProfile -File scripts/qa/persist06-edge/remote-hard-off.ps1 -QaOrigin 'https://ORIGEN-QA-AUTORIZADO'
```
Reemplazar origen; introducir el access_token temporal de la sesión QA en el prompt oculto local. No ejecutar con transcripción/debug. Compartir sólo P06_REMOTE_HARD_OFF channel=read status=404 disabled=True, write mismo estado y P06_REMOTE_AUTH_HARD_OFF_PASS, o código de error sanitizado. No compartir token. V1 ignora configuración y no accede SQL. Un 401 válido puede indicar problema de JWT de gateway: investigar sin deshabilitar verificación.

## Secuencia después de aprobar TI y CI
Preflight fresco 85/85, roles y ACL, no colisión, controles apagados; validar artifact single-file y hash. Publicación nueva variante RO con flag OFF, verify_jwt true, confirmar código/hash y HTTP con cuenta QA. Provisión segura sólo RO; LOGIN RO sólo en ventana, control maestro OFF inicialmente, RW siempre NOLOGIN/OFF. Verificar TLS y rol efectivo con pooler sin fallback ni acceso directo tablas. Mapear actor/sesión explícitos y principal sintético, permiso READ únicamente, expiración acotada; semillas sintéticas revisadas. Activar control maestro y flag read para prueba SNAPSHOT/READ, negar actor/módulo ajeno, write bloqueado. Cierre: controles OFF, revocar admisiones, cerrar conexiones/pools, NOLOGIN y contraseñas anuladas, claves eliminadas, volver a v1 HARD OFF si procede, confirmar huella y recibos. No activar automáticamente desde CI. Las pruebas remotas reales requieren autorización y evidencia; si falta algo mantener HOLD.

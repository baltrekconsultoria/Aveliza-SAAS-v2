# NET-09 — cambio de administrador individual

Data autorizó en la consulta comunicada la confirmación individual de la identidad de pruebas y el cambio de rol de la cuenta corporativa usada como QA. Se conserva el administrador de Data y no se eliminan usuarios. La confirmación del correo de la identidad NET-09 sigue condicionada a acreditar control efectivo del alias. No compartir correos, UUID, contraseñas, tokens ni resultados privados.

## Antes de la asignación

El responsable confirma que el servicio local `net09_f5b` apunta al proyecto autorizado, que el objetivo es la cuenta corporativa correcta y que no habrá cambios simultáneos de rol durante esta intervención. En la raíz, un mantenedor usa:

```powershell
& 'docs/f2/net09-ro/F5C_REVISAR_BUYER.ps1'
```

Solicita UUID y contraseña por entrada oculta y consulta en transacción de solo lectura el perfil buyer activo, conductor, grants NET-09, deberes/grants/cargas T2 y binding P06, incluidos registros históricos. Los booleanos son señales para que el responsable inspeccione privadamente las asociaciones presentes y evalúe el impacto de ampliar los permisos: no son una lista exhaustiva de asociaciones ni prueban ausencia de URLs firmadas o relaciones externas. Si faltan objetos o el perfil no coincide, detener. `REVISADO` en el paso siguiente es una atestación, no una comprobación automática ni una prueba de autorización.

## Cambio y comprobación

Data, u otro administrador activo autorizado y distinto del objetivo, ejecuta con su **propia** sesión Auth; no transfiere contraseña:

```powershell
node scripts/ops/net09CambioAdmin.mjs
```

Introducir la clave publicable, credenciales del actor y UUID del objetivo en oculto. Tras confirmar `REVISADO`, el programa valida actor y objetivo y vuelve a hacerlo tras `ASCENDER`. Invoca una sola vez `admin_set_user_role` con correlación nueva, comprueba perfil activo y una entrada de auditoría que corresponde al actor, objetivo y transición buyer→administrator, y cierra solo la sesión creada. Esperar `F5C_ADMIN_INDIVIDUAL_AUDITADO_PASS` y `F5C_ADMIN_LOGOUT_LOCAL_PASS`.

El preflight y la RPC son operaciones separadas: otra intervención podría cambiar el perfil entre la última lectura y el bloqueo de la RPC. La ventana estable es necesaria; la comprobación posterior de auditoría detecta un rol anterior inesperado, pero no convierte la RPC en compare-and-swap. Si falla o se interrumpe después de iniciar la RPC, o falta el marcador de auditoría, detener y consultar perfil y auditoría por lectura antes de cualquier reintento. Si el logout no se confirma, revisar esa sesión por canal administrativo. El token de acceso puede continuar válido hasta expirar.

## Recuperación

Si el responsable decide y autoriza recuperar el rol anterior, **otro administrador activo distinto del objetivo** revisa privadamente el impacto y usa `node scripts/ops/net09CambioAdmin.mjs --recuperar`. El preflight de buyer anterior no aplica a un perfil ya administrador. El flujo exige perfil objetivo administrator activo, confirmación `RESTAURAR`, una RPC administrator→buyer, verificación de auditoría y logout local. No modifica directamente profiles ni utiliza postgres como actor. Verificar la continuidad de administradores y el impacto antes de restaurar; no ejecutar esta recuperación automáticamente.

## Continuidad

Una vez acreditada la entrega al alias y autorizada su confirmación específica, usar la herramienta existente `net09ConfirmarCorreo.mjs`; después ejecutar el preflight de asociaciones de la identidad nueva y `net09F5cProfile.mjs` con el nuevo administrador individual. Las pruebas locales de este procedimiento son simuladas y no acreditan Auth, auditoría o esquema alojados. La concesión de dos horas se ejecuta solo inmediatamente antes de F6.


# NET-09 F5A — paquete operativo de ventana, aún no autorizado

> **Actualización posterior F5B:** el operador comunicó instalación de la candidata exacta y dos postflight PASS; ChatGPT comunicó confirmación independiente de 90 versiones y controles de seguridad, según [checkpoint](../INT_F03_7_NET09_RO.md). El corte F5A de 89 y las frases de autorización pendiente que siguen son históricos. La migración instalada se conserva en `supabase/migrations/20261128194132_net09_ro_f3d_candidate.sql` con blob `10298f4b0f81c6936dc1cae17468f4962b9f423d` y SHA-256 `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`. No usar el verificador histórico que exige 89 contra el HEAD de 90. F5C/F6 y el alcance propuesto siguen pendientes de confirmación definitiva; ver [procedimiento](F5C_F6_OPERACION_PREPARADA.md).

[Run 46187525554](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46187525554), SHA `f70416f1e7416059c41a23f6c62cd91642d50f7f`: **PASS** focalizado de tipos Vite, navegador con origen sintético/red bloqueada e inspección del bundle y cabeceras propuestas; no se desplegó.

El primer run de frontend [46187392970](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46187392970) falló porque el directorio de inventario `dist` no existía en el runner limpio; se corrigió la creación del directorio de QA. No hubo despliegue.

Estado: preparación local, sin enlace ni dry-run conectado. C1/C2 cerrados en planificación de coordinación `e5c2810ba7d3cca5a504f4fe3b12a291a9623162`; C4 requiere coordinación Data/TI. El operador informó 89 versiones y worker cerrado; repetir la comprobación en la ventana. D2 sigue sin conceder.

## Corte reproducible y aislamiento

Desde la raíz del worktree y con los objetos Git de Data `55aea0dcd5d8784455a7cafaf1237f998b8be01e` disponibles, ejecutar:

```powershell
# Si falta el commit Data, recuperar solo su referencia de auditoría:
git fetch --no-tags https://github.com/baltrekconsultoria/Aveliza-SAAS-v2.git refs/heads/review/net09-persist07-integrated-20261128
git cat-file -e '55aea0dcd5d8784455a7cafaf1237f998b8be01e^{commit}'
node scripts/qa/net09F5aInstallCut.mjs prepare
node scripts/qa/net09F5aInstallCut.mjs promote
node scripts/qa/net09F5aInstallCut.mjs verify
```

El script falla si ya existe `dist/net09-f5a-install-cut`; no lo borra ni sobrescribe. Trabajar con un checkout y directorio temporal nuevos o verificar la copia existente. `prepare` contrasta las 89 entradas y blobs del HEAD con el árbol Data, MD5 de versiones `89b720a5218e6a3374cece9edd474168`, unicidad y última versión `20261128190329`; extrae los bytes Git LF en una copia con configuración local no vinculada. `promote` añade únicamente `20261128194132_net09_ro_f3d_candidate.sql` a esa copia, compara SHA-256 `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383` y vuelve a comprobar todas las entradas. El [manifiesto](F5A_MANIFIESTO_CORTE.txt) lista cada SHA-256 y blob Git; el marcador `candidate-not-promoted` describe la fase inicial. Se verificaron 89→90 archivos, ausencia de versiones reservadas antiguas o candidatas duplicadas y rechazo de alteración de un byte. La copia generada queda bajo `dist`, ignorada por Git y sin `.git`, `.temp` ni vínculo al alojamiento. La candidata no se mueve en las ramas activas.

Para ejecutar D2 se requiere una copia de ventana separada y autorizada, derivada de este corte; registrar identidad del proyecto de destino por canal seguro. No convertir la copia preparada aquí en un enlace productivo durante F5A. La CLI 2.117.0, verificada con `supabase db push --help`, admite `--dry-run`, `--project-ref` y `--skip-vault`; este último evita actualizar Vault. No se ha ejecutado ninguno de los comandos conectados.

## Secuencia de TI para ventana D2

**Cada paso exige resultado explícito conforme; un error, ausencia de evidencia o cambio de alcance detiene los posteriores.** El responsable documenta D2, proyecto, alcance, ventana exclusiva, instalador, responsable de recuperación y canales seguros antes de abrir la conexión. Un operador autorizado confirma que la conexión PostgreSQL y `--project-ref` apuntan al mismo proyecto aprobado; no escribir contraseñas en argumentos ni logs. Data confirma worker detenido en configuración y SQL, ninguna ejecución en curso y ausencia de trabajo concurrente sobre el esquema; si no puede acreditarlo, parar.

1. Repetir inventario e historial (`89` y MD5 anterior), versión PG17, roles/membresías/ACL, funciones, RLS, esquemas expuestos, Security Advisors, 15 paquetes y `verify_jwt`, y configuración efectiva de Auth/roles/flags/allowlists sin revelar secretos. Confirmar worker cerrado, 0 EXECUTE efectivos de service_role en las dos funciones worker_step identificadas y 0 RPC NET-09 existentes. El catálogo Edge no demuestra variables runtime. Cualquier deriva o visibilidad incompleta detiene el proceso.
2. En `psql` con conexión verificada y segura ejecutar `psql -X -v ON_ERROR_STOP=1 -f docs/f2/net09-ro/preflight_f3d_gate_solo_lectura.sql`. Exigir código 0 y `NET09_PREFLIGHT_GATE_PASS`; también aprobar la revisión manual anterior. Confirmar respaldo utilizable, alcance de recuperación y responsables. El gate no sustituye la revisión manual.
3. Cotejar de nuevo la copia de ventana, el SHA-256 LF y el proyecto. Solo con D2, ejecutar `supabase db push --project-ref <PROYECTO_AUTORIZADO> --skip-vault --dry-run --workdir <COPIA_DE_VENTANA>`. Exigir código 0 y revisar que la salida enumere **exclusivamente** `20261128194132_net09_ro_f3d_candidate.sql`; si la salida no es inequívoca, parar. Mantenerla privada y no incluir credenciales en el comando.
4. Si los pasos anteriores y la autorización siguen vigentes, ejecutar `supabase db push --project-ref <PROYECTO_AUTORIZADO> --skip-vault --workdir <COPIA_DE_VENTANA>`. No usar `--include-all`, `migration repair` ni SQL manual como sustituto del migrador. Registrar versión CLI, versión aplicada y resultado sin datos comerciales.
5. Antes de alta, ejecutar `psql -X -v ON_ERROR_STOP=1 -f docs/f2/net09-ro/postflight_f3d_gate_solo_lectura.sql`, exigir código 0 y `NET09_F3D_POSTFLIGHT_GATE_PASS`. Verificar 90 versiones, MD5 `b2213366de1c171b29a4ea7e1ce423fe`, funciones/ACL/RLS/exposición, cero asignaciones y concesiones inesperadas, worker cerrado y Advisors. Comparar el resto del inventario manualmente. Un gate automático no acredita todos los controles.
6. Solo si D2 incluye las acciones siguientes y todo el postflight es conforme: alta individual, concesiones, certificación F6 y hosting borrador según [D2](F3D1_SOLICITUD_D2.md). La promoción definitiva exige D3 distinta. Registrar evidencias por canal privado; no publicar datos, identificadores comerciales ni secretos.

## Recuperación y parada

| Estado | Acción de TI/Data bajo el procedimiento aprobado |
|---|---|
| Antes de enviar la migración, dry-run o preflight falla | No aplicar; conservar evidencia saneada y volver a conciliar. |
| Aplicación iniciada, conexión o resultado incierto | Parar; consultar catálogo y `schema_migrations` en solo lectura para determinar si la transacción y registro completaron. No reintentar ni reparar a ciegas. Coordinar Data/TI. |
| Migración registrada, postflight falla antes de altas | Parar altas y deploy; determinar los objetos realmente creados y aplicar la estrategia de recuperación aprobada. Los scripts de desactivación requieren precondiciones y no son reversión integral. |
| Acceso NET-09 ya disponible y requiere cierre | Bajo D2/procedimiento aprobado, ejecutar `desactivacion_candidata.sql` como instalador tras verificar sus precondiciones; retira EXECUTE de wrappers y funciones privadas y conserva concesiones. Verificar denegación. No reabrir helpers heredados. |
| Cierre completado, recuperación autorizada | Tras revisar causa, catálogo y alcance, `recuperacion_candidata.sql` restaura EXECUTE previsto y conserva concesiones; verificar ámbito y denegación. Solo si se autoriza recuperar acceso. |
| Daño de infraestructura o necesidad de reversión global | El responsable aplica el plan de respaldo/recuperación de infraestructura aprobado con Data/TI. Desactivar NET-09 no elimina roles, enum, funciones, políticas ni cambia el historial. No borrar enum ni reescribir historia. |

## Identidad y concesión

El trigger versionado `tg_handle_new_user` crea perfil `role=NULL` e `is_active=false`. En stack local, Auth y PostgREST reales con identidades inventadas confirmaron perfil inactivo sin asociación de conductor ni grant, asignación directa `admin_set_user_role(...,'net09_viewer',...)` sin rol temporal, activación posterior `admin_set_user_active`, acceso acotado, expiración y revocación. El alta administrativa alojada no se ha ensayado: TI debe confirmar canal Auth que crea usuario inactivo sin rol operativo temporal y canal seguro para las RPC; `admin-invite-user` actual no admite el nuevo rol. Si no existe canal, parar y decidir un cambio mínimo y autorización de despliegue aparte.

Data/TI autoriza individualmente perfil, ruta, compra y fecha/hora futura de vencimiento. El mantenedor de BD usa una sesión privada autorizada, por ejemplo `psql` interactivo: asigna `profile_id`, `route_id`, `purchase_order_id`, `expires_at` con `\set` sin volcar la sesión a logs públicos y ejecuta `\i docs/f2/net09-ro/f5a_concesion_plantilla.sql`. La plantilla aborta si el perfil no es net09_viewer activo, la ruta no corresponde a la compra, la fecha no es futura o el grant ya existe. Para revocar, definir `profile_id` y `route_id` y ejecutar `\i docs/f2/net09-ro/f5a_revocacion_plantilla.sql`; aborta si no actualiza exactamente un grant vigente. Los parámetros y sus aprobaciones se custodian fuera de Git. Las plantillas se ejecutaron solo con valores sintéticos; no conceden permisos por sí mismas ni constituyen autorización de uso.

## Hosting y límites de evidencia

[Configuración Netlify propuesta](netlify.conectado.propuesta.toml): sitio independiente, build aislado `t1-read-local.html`, `ignore = "exit 0"` (no despliegue automático), variables públicas, CSP con origen explícito y cabeceras `no-store`, `noindex`, `nosniff`, DENY y `no-referrer`. La CLI genera el artefacto únicamente tras autorización y con URL/clave publicable aprobadas; no usar llaves secretas ni reutilizar el sitio NET-08. La entrada fija el origen del proyecto, por lo que el test F5A sustituyó solo esa comparación en memoria por loopback; no modifica el origen de producción ni prueba conectividad alojada.

El build sintético incorporaba `MockAuthAdapter` y usuarios de ejemplo; se cerró esa dependencia exclusivamente en `vite.t1-local.config.ts` con un módulo virtual que falla si se intenta usar el adaptador mock. Sin cambiar el Auth compartido ni NET-08. La compilación QA y el [ensayo de navegador](../../../scripts/qa/net09F5aBrowser.qa.mjs) pasaron con Auth simulado, red exterior bloqueada, sesión en memoria, siete columnas, una RPC por acción, denegación y descarte de respuesta tardía. [Escáner](../../../scripts/qa/net09F5aBundleCheck.mjs) pasó ausencia de módulos de fixture/QA demo y nombres de RPC amplias conocidas, tokens JWT y claves secretas con formato reconocible en el bundle sintético. Esto no demuestra ausencia de todos los secretos posibles ni certifica un build futuro; volver a inspeccionarlo en la ventana. Algunas piezas de presentación HMI compartidas se usan solo como componentes visuales. La CSP y cabeceras son propuestas, no respuestas reales del proveedor.

El chequeo de TypeScript focalizado de los dos archivos Vite pasó. `tsc --noEmit` global falló en `scripts/qa/net09F3c3eP06.ts` por tipos globales Deno ausentes y un diagnóstico de comparación; no se ha corregido ni se atribuye al cambio F5A. La build y prueba de navegador no requieren acceso real a Supabase.

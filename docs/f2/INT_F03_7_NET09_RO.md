# INT-F03.7 — checkpoint NET-09-RO

Actualizado el 27/11/2026. Responsable de aprobación funcional y Data: por confirmar. Trabajo local sobre `feat/f2-int-f03-5-local-20261126`; el commit del presente documento identifica este corte. Sin integración remota, instalación ni despliegue de NET-09.

## Referencia publicada NET-08-QA

El operador informa publicación y verificación de NET-08-QA y notificación al funcional el 27/11; no se ejecutó una comprobación remota en este corte. Código `7ec4db68f95bf0f91184b16fe74bc7d61a3d7205`, deploy reportado `6b09a92c27f5016e74ad7399`, ZIP `NET_08_QA.zip`, SHA-256 `c0f3060ba6bbeb2cb1590ec37377f5c5f4d4989be001c857ffb46d45d78177c1`, carpeta `NET_08_QA_STATIC`; ambos permanecen en el directorio padre del worktree y se conservan. El deploy y artefacto citados son referencia de reversión para su sitio sintético; no se ha probado una reversión ni se autoriza operación de hosting. NET-07 sigue como referencia anterior.

## Estado de NET-09-RO

La entrada separada `t1-read-local.html`, `src/t1ReadLocal/` y `vite.t1-local.config.ts` utiliza el Auth Supabase existente con correo y contraseña individual, perfil activo y administrador en el gate actual. No monta shell normal, P07, balanzas, Balance, captura, recepción o fixtures como fallback. El panel muestra rutas por fecha, selección, compras y Proveedores/Módulos de solo lectura; las siete columnas mantienen guiones cuando falta equivalencia. El cliente aislado configura `persistSession:false` en su build y mantiene sesión solo en memoria; al recargar se pierde. El cliente de la aplicación normal conserva su configuración previa. No se crean cuentas ni contraseñas propias.

**No publicar ni usar aún como NET-09 conectada.** La implementación C.5A del panel todavía llama a las tres RPC existentes de amplitud excesiva y hasta que exista el contrato mínimo no satisface minimización de transporte. El puerto propuesto `intF037MinimalRoute.ts` no importa Supabase, no contiene nombres de RPC ni tiene transporte o endpoint productivo; el panel acepta su interfaz, probado con fixtures. Falta que Data apruebe e instale el contrato, que el equipo implemente y certifique su transporte explícito, y que se revisen sus autorizaciones. Ausencia de datos, errores o denegaciones nunca sustituyen datos reales por fixtures. No se afirma que la entrada existente esté lista para entrega protegida.

[Contrato para Data](propuestas-int-f03-7/CONTRATO.md) · [diseño SQL local](propuestas-int-f03-7/diseno_consultas.sql) · [casos de prueba SQL](propuestas-int-f03-7/casos_prueba.sql). Son propuestas con barrera deliberada de ejecución, fuera de migraciones, sin grants ni función alojada. El diseño no inventa un rol final; por autorización de servidor pendiente no se puede ejecutar ni validar contra un esquema real. La guía de Supabase fue consultada localmente; no se consultó su documentación remota ni changelog por la restricción explícita de no acceder a servicios remotos.

## Hosting y configuración por acordar

- Separar origen, ruta y artefacto de NET-08-QA; no sobrescribirlo. HTTPS, sin PWA/service worker, sin caché para HTML y respuestas autenticadas; noindex/nofollow, nosniff, DENY y no-referrer. Validar cabeceras efectivas con el proveedor de hosting.
- Propuesta CSP a validar en el entorno aprobado: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://<origen-supabase-aprobado>; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`. Añadir solamente orígenes imprescindibles y aprobados si Auth requiere alguno; nunca `connect-src *`. Comprobar CSP real y que el navegador no necesite otros servicios.
- Configuración pública al compilar: `VITE_AUTH_MODE=supabase`, `VITE_QA_MODE=false`, `VITE_ENABLE_T1_PURCHASE_READ=true`, `VITE_ENABLE_T2_PRODUCTIVE_RPC=false`, `VITE_ENABLE_WAREHOUSE_T2_PREVIEW=false`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del entorno autorizado; ambas últimas se obtendrán por canal aprobado y no se registran aquí. El gate actual fija un proyecto y exige formato de clave: Data debe confirmar compatibilidad antes de ensayar. No usar service role ni secretos en frontend. La build incorpora estos valores y no es intercambiable entre entornos.
- Auth: permitir correo/contraseña mediante el proveedor existente; confirmar acceso y rol individuales, origen y allowlist de redirecciones/Auth, duración/revocación de sesión y política de acceso con Data. No ampliar rol por necesidades de UI. Sesión no persistente en esta entrada no revoca tokens ya emitidos ni sustituye controles de servidor.

## Verificación local y siguiente paso

Pasaron TypeScript, prueba del puerto propuesto con fixtures, regresión del panel existente y prueba montada del panel con puerto inyectado. Se cubrieron filtros, dos operaciones acotadas, cero/nulo, versiones, truncamiento, denegación, cancelación, cambio de sesión y exclusión de lecturas concurrentes. El build independiente se ensayó con configuración y Auth ficticios, transporte interceptado y red externa bloqueada; sesión no escrita en localStorage y sin solicitudes de mutación observadas. Las RPC que ejercita ese ensayo son las actuales simuladas, no el contrato nuevo. Las pruebas antiguas fallidas de NET-08-QA no afectan directamente a este puerto y quedan como deuda en INT-F03.5C.6. No se han ejecutado SQL ni pruebas contra base de datos.

Alexis/Data debe decidir alcance de roles, proyección y permisos, límites/semántica de versiones y entorno; la secuencia de instalación y certificación acotada está en el contrato. SP-12 NO-GO.

Para preparar o revisar una publicación por entorno, usar la [plantilla de checklist de Netlify](CHECKLIST_DEPLOY_NETLIFY.md). El uso de la plantilla no autoriza un despliegue ni cambia el estado de NET-09-RO.

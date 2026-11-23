# Despliegue controlado Hostinger - Aveliza PostHog

Fecha de preparación: 2026-11-23. Destino: `https://dimgrey-goat-908177.hostingersite.com`.
Este procedimiento **no autoriza ejecutar** el reemplazo sin una ventana operativa
aprobada y una copia restaurable de `public_html`.

## Identificación inequívoca del artefacto

- PR de origen: #31, rama `fix/posthog-hostinger-release-20261123`.
- Ejecución CI: [Hostinger release ZIP](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45273450661)
  (referencia histórica; si el PR cambia, usar **el nuevo** resultado de CI).
- Artefacto GitHub Actions: `aveliza-hostinger-zip`, que contiene un ZIP interno
  `aveliza-hostinger.zip`. **Subir únicamente el ZIP interno** a Hostinger.
- Verificar el SHA del commit de la ejecución y que sea exactamente el commit
  aprobado; nunca utilizar un ZIP de un commit anterior o de un PR aún no aprobado.
- Abrir el ZIP interno **antes** de instalar: deben verse en su raíz
  `index.html`, `.htaccess`, `assets/`, `sw.js` y `registerSW.js`
  cuando sean generados. No debe existir una carpeta `dist/` contenedora
  ni archivos con barra invertida en sus nombres.

## G0 - Preflight / GO-NO-GO (no publicar si falla)

1. Confirmar autorización del responsable funcional y horario de menor operación.
2. Verificar que el ZIP proviene del último CI aprobado con estado `success`.
3. Verificar que Hostinger apunta a `public_html` y anotar hora, operador,
   commit, ZIP y rutas de cada respaldo.
4. Confirmar que se puede restaurar el estado anterior y que el contenido
   del servidor no incluye cargas de usuarios o directorios fuera del build.
   No borrar archivos de terceros ni documentos de operación.
5. Comprobar tamaño, nombres y estructura del ZIP y la presencia de archivos
   `assets/index-*.js` y `assets/index-*.css`.
6. Identificar cualquier caché/CDN activa y confirmar quién puede purgarla.

## G1 - Respaldo completo, privado y verificable

1. En Hostinger File Manager, **copiar todo** `public_html/` (incluidos los
   archivos ocultos como `.htaccess`) a una ubicación privada **fuera**
   de `public_html/` accesible solo al administrador del hosting.
2. Descargar una copia a almacenamiento privado autorizado. No colocar
   respaldos ZIP dentro de la raíz web pública.
3. Verificar que el respaldo tiene `index.html`, `.htaccess`, `assets/`,
   service worker y cualquier archivo ajeno al build que ya existiera.
4. Registrar el nombre único del respaldo, su tamaño y, si se dispone, SHA-256.
   **Sin respaldo verificado: NO-GO.**

## G2 - Carga en secuencia de mínimo riesgo

1. Subir `aveliza-hostinger.zip` al área temporal privada del hosting.
2. Extraerlo allí y confirmar que `assets/` es una carpeta con JS y CSS;
   si el extractor deja nombres literales como `assets\index-*.js`, detener.
3. Copiar **primero** los nuevos activos versionados `assets/` a
   `public_html/assets/`, conservando los assets antiguos durante la ventana.
4. Comprobar por URL directa que los nuevos JS/CSS devuelven HTTP 200 y MIME
   correcto. Cualquier respuesta HTML para assets es **NO-GO**.
5. Mantener una copia de los ficheros raíz que serán reemplazados. Instalar
   `.htaccess` solo tras comprobar diferencias respecto al original.
6. Reemplazar `index.html` **al final** del cambio de assets. Actualizar
   `sw.js`, `registerSW.js` y los `workbox-*.js` generados con el mismo
   paquete. No purgar activos con hash anterior antes de finalizar QA.
7. No ejecutar `supabase db push` ni modificar RLS, Auth o credenciales.

## G3 - Verificación funcional inmediata

1. Purgar caché de Hostinger; purgar CDN adicional solo si está en uso.
2. Probar en ventana privada la URL sin parámetros y `/dashboard` tras login.
3. En Red, confirmar JS/CSS nuevos con HTTP 200 y MIME de script/hoja de estilo
   (no `text/html`), y que las peticiones a `https://us.i.posthog.com`
   se emiten tras acceder y navegar módulos.
4. Verificar un acceso autorizado y lecturas de Panel de Control, Compras MP,
   Programación T1 y Mi Carga según perfiles disponibles. Evitar operaciones
   que cambien datos en producción solo por QA.
5. Verificar en PostHog **eventos recibidos** `$pageview`, `$identify` y
   `module_viewed` desde el dominio productivo; comprobar rol y módulo sin
   exponer datos personales de usuarios.
6. Si persiste versión antigua, diagnosticar caché Hostinger > CDN > navegador
   > PWA Service Worker, en ese orden. No desregistrar indiscriminadamente
   service workers de los operadores.

## G4 - Criterios para revertir

Revertir inmediatamente ante: pantalla blanca, errores de autenticación
generalizados, JS/CSS con MIME incorrecto, fallas en módulos críticos,
o interrupción operativa. La ausencia aislada de un evento PostHog requiere
diagnóstico, pero si el objetivo del despliegue no se cumple, aplicar
rollback durante la misma ventana.

1. Pausar nuevas operaciones de publicación y avisar al responsable.
2. Restaurar del respaldo privado los ficheros raíz previos
   (`index.html`, `.htaccess`, `sw.js`, `registerSW.js`,
   `workbox-*.js`) y los `assets/` originales completos.
3. Conservar otros archivos operativos no relacionados. Purgar caché
   Hostinger/CDN y probar la URL original sin query string.
4. Validar login, navegación y métricas básicas del ERP. Registrar incidente,
   hora y commit afectados.
5. Si se detectó un rollback incompleto, restaurar la copia completa
   previa siguiendo el procedimiento aprobado de Hostinger.

## G5 - Cierre documentado

Registrar commit aprobado, GitHub Action run ID, nombre/SHA de ZIP,
responsable, fecha/hora, resultado de QA funcional, estado de PostHog
y ubicación del respaldo. Solo entonces eliminar los recursos temporales
privados; conservar el respaldo por el periodo interno de recuperación.

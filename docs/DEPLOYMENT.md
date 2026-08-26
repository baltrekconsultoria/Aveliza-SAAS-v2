# Deployment

Ver también: [ARCHITECTURE.md](ARCHITECTURE.md) · [PWA_OFFLINE.md](PWA_OFFLINE.md) · [DATABASE.md](DATABASE.md)

Dos despliegues independientes: **Supabase** (schema/RPC/RLS) y **frontend estático** (Hostinger). No están acoplados — se pueden desplegar en momentos distintos.

## Supabase (schema/RPC/RLS)

Flujo real usado en este proyecto (vía Supabase CLI, enlazado al proyecto Cloud):

```bash
git branch --show-current          # development
git status -sb
git fetch origin
git rev-list --left-right --count origin/development...HEAD   # esperado: 0 0

npx supabase migration list         # confirma qué está local vs. remoto
npx supabase db push --dry-run      # previsualiza qué migraciones se aplicarían
# revisar la(s) migración(es) pendiente(s) antes de aplicar — nunca a ciegas
npx supabase db push                # aplica solo lo pendiente
npx supabase migration list         # confirmar local == remote tras aplicar
```

Reglas:

- Nunca editar una migración ya aplicada — siempre una migración nueva.
- Si `migration list` muestra pendientes inesperados (no solo el que se está trabajando), detenerse y entender por qué antes de `db push`.
- Verificación post-deploy: releer el schema/RPC afectado vía MCP en modo solo lectura (`list_tables`, `execute_sql` de SELECT) y confirmar que la app en desarrollo local ya no falla por el contrato antiguo.

## Git

- Rama de integración: `development`.
- Nunca `git add .` / `git add -A` — stage explícito de los archivos que realmente cambiaron.
- `.mcp.json` es configuración local de MCP — **nunca se agrega al repositorio**, permanece `untracked`.
- Antes de push: `git fetch origin` + `git rev-list --left-right --count origin/development...HEAD` — si el remoto avanzó, no forzar; traer los cambios primero.
- Sin secretos, service-role keys, contraseñas ni tokens en ningún commit.

## Frontend (Hostinger)

El frontend productivo actual se despliega como **build estático de Vite en Hostinger** — no hay despliegue en Vercel para el frontend productivo actual, ni backend Node en producción.

```bash
npm run build
```

Genera `dist/` con, típicamente:

```
dist/
  index.html
  .htaccess          (si está presente en el proyecto/plantilla de deploy)
  assets/
    index-*.js
    index-*.css
  registerSW.js
  sw.js
  workbox-*.js
```

**El contenido de `dist/` va directamente bajo `public_html/`** — no la carpeta `dist` en sí:

```
public_html/
  .htaccess
  index.html
  assets/
    index-*.js
    index-*.css
  registerSW.js
  sw.js
  workbox-*.js
```

### Lección del último despliegue: ZIP mal generado en Windows

Un ZIP creado con `Compress-Archive` de PowerShell fue interpretado incorrectamente por el File Manager de Hostinger: en vez de crear la carpeta `assets/` con `index-XYZ.js` adentro, generó un **archivo cuyo nombre literal era** `assets\index-XYZ.js` (la barra invertida quedó como parte del nombre, no como separador de carpeta). Resultado: `/assets/...` no existía realmente como ruta.

Como el `.htaccess` implementa fallback SPA (toda ruta no encontrada devuelve `index.html`), las peticiones a `/assets/index-*.js` y `/assets/index-*.css` terminaban recibiendo el HTML de `index.html` en vez del archivo real.

**Síntomas de este problema específico:**

- Página en blanco, o HTML sin estilos.
- CSS rechazado por el navegador con `Content-Type: text/html` en vez de `text/css`.
- JavaScript de módulo rechazado con `Content-Type: text/html` en vez de un MIME de JavaScript.

**Antes de subir un ZIP generado en Windows, verificar que `assets/` sea una carpeta física real** dentro del ZIP (no un archivo con `\` literal en el nombre) — abrir el ZIP y confirmar visualmente la jerarquía, o subir los archivos sin comprimir/vía FTP si hay dudas.

### Validación recomendada tras cada despliegue

Comprobar directamente en el navegador o con `curl -I`:

```
GET /assets/index-*.css   → HTTP 200, Content-Type: text/css, contenido CSS real
GET /assets/index-*.js    → HTTP 200, Content-Type de JavaScript, contenido JS real
```

Si cualquiera de los dos devuelve HTML (`Content-Type: text/html`) — el problema es que ese archivo no existe realmente en `public_html/assets/`, no un problema de caché ni de Service Worker todavía.

### Caché (Hostinger / CDN / navegador — tres capas distintas)

Después de reemplazar archivos en producción, purgar **en este orden**, y solo avanzar al siguiente paso si el anterior no resuelve:

1. **Purgar caché de Hostinger** (panel de hosting).
2. **Purgar CDN**, si está activo delante del sitio.
3. **Probar la URL real sin query-string** (no solo con un cache-buster) — se detectó en el último despliegue que una URL con `?v=...` podía devolver el recurso correcto mientras la URL normal seguía sirviendo una respuesta cacheada anterior; probar ambas para aislar dónde está la caché vieja.
4. **Probar en ventana privada/incógnito** (descarta caché del navegador del propio operador).
5. **Solo después de descartar 1–4, diagnosticar el Service Worker** (`sw.js`/Workbox) como posible causa de servir una versión antigua — no es la primera hipótesis a probar.

No modificar `.htaccess` como primera respuesta ante una página en blanco o un error de MIME — primero confirmar con la validación de arriba si el problema real es que `/assets/*` no existe físicamente o está cacheado en alguna de las tres capas.

### PWA en producción

`registerSW.js`, `sw.js`, `workbox-*.js` se regeneran en cada build con nombres/hashes nuevos. `registerType: 'autoUpdate'` hace que el navegador adopte la versión nueva del Service Worker en la siguiente carga, pero un usuario con una pestaña abierta desde antes del deploy puede seguir corriendo la versión vieja hasta que recargue — al reportar "veo la versión anterior" tras un deploy, distinguir primero cuál de las tres capas de caché (navegador/PWA, Hostinger, CDN) es la responsable antes de asumir que es un bug de código.

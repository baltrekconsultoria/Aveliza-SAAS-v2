# Instalación y recuperación (24/12/2026)

## Publicar la web (sin cambios de base)

Requisitos: Node 24, repositorio en la rama vigente, acceso al equipo de Vercel `alexiscasasrs-projects`, URL y clave **publicable** de Supabase (panel del proyecto → API). Nunca usar la clave secreta.

```powershell
npm ci
```
Definir las variables en la sesión (valores públicos; no guardarlas en el repositorio):
```powershell
$env:VITE_AUTH_MODE='supabase'
$env:VITE_SUPABASE_URL='<url del proyecto>'
$env:VITE_SUPABASE_PUBLISHABLE_KEY='<clave publicable>'
$env:VITE_ENABLE_F2_EVAL_PERSISTENCE='true'; $env:VITE_F2_ORDER_LIMITS='true'; $env:VITE_F2_SEX_REDISTRIBUTION='true'
$env:VITE_F2_CLOSE_WITHOUT_RECEPTION='true'; $env:VITE_F2_CAPTURE_ANNULMENT='1'; $env:VITE_ENABLE_P07_SELECTIVE_READ='true'
$env:VITE_F2_T2_MASTERS='true'; $env:VITE_F2_TRUCK_CONFIRM='true'; $env:VITE_F2_DES_ACTIONS='true'
$env:VITE_F2_DELIVERY='true'; $env:VITE_F2_SITE_DAY_READ='true'; $env:VITE_F2_ADDITIONAL_ORDER='true'
```
No definir `VITE_F2_PHYSICAL_SCALE` (balanza física) ni `VITE_F2_DAY_ASSIGNMENTS` (su SQL no está instalado).
```powershell
npx vite build --config vite.f2-live.config.ts --outDir salida --emptyOutDir
```
La compilación genera `_headers` y `_redirects` (formato Netlify). Para Vercel, el paquete publicado lleva en su lugar un `vercel.json` con las mismas cabeceras (incluida la `Content-Security-Policy` de `_headers`) y la reescritura a `index.html`. La forma más segura de obtenerlo es descargar el `vercel.json` del despliegue vigente desde el panel de Vercel y actualizar solo la CSP.
```powershell
npx vercel@68.5.0 deploy salida --prod --scope alexiscasasrs-projects
```
(elegir el proyecto existente `avelizafase2`).

Comprobar después: ingreso, Pesadas, origen y destino visibles, consulta de pedidos.

## Volver a la versión anterior

Vercel → proyecto `avelizafase2` → Deployments → elegir el despliegue → «Promote to Production» (o `vercel rollback <dpl>`). No toca la base.

| Despliegue | Contenido |
| --- | --- |
| `dpl_6g8g1i6vMDWaKC8SmfZakK4DwsZd` | `f3cdef6`, **vigente** |
| `dpl_3DXcFtZQVnq4p9RD9so4PAGL74wj` | `63c19eb`, anterior (sin PES-18) |
| `dpl_B83UqKLLaCLqQnWbsv4mtLhHSivA` | `f144a03`, anterior (sin PES-14/15/17) |
| `dpl_GahinWoQYbtST2QeimH5AT5xAEYA` | `3151cdc`, estabilización sin la corrección de un aviso |
| `dpl_3TvFsVSRHufT5fM9nLiZTfZKYw7n` | `b43554d`, anterior |
| `dpl_F9muaRP9LQZaQxzR4yb1rbS3hXiD` | `08b07e3`, con el aviso comercial duplicado en Pesadas |
| `dpl_2icMvNRMFhQnr6GR2D5ecvuPCKth` | `fba8403`, anterior a este cierre |
| `dpl_13kz4DKCc3SMmqHX5u3Vz4DTnWvR` | `f6b3668` |

Volver de `08b07e3` a `fba8403` es compatible: no hay cambios de datos ni de SQL. Las listas y el chofer elegidos se guardan en el navegador y la versión anterior los ignora.

## SQL

El cierre de la mañana no instaló SQL; el de la tarde, solo el de salida (abajo). Los anteriores se aplican con `psql` como `postgres` desde `supabase/candidates/`, uno por archivo, y cada uno tiene su `.rollback.sql` (leer la cabecera: algunos se niegan a revertir si hay historial). La continuidad de jornadas se instaló con `supabase/candidates/cierre06.install.psql`. No escribir la contraseña en comandos ni archivos del repositorio.

### Instalado el 24/12: salida por el pesador (AVZ-DES-06)

Ensayado en la pila local (instalar, revertir e instalar) e instalado en la base. Para reinstalar tras una reversión, como `postgres`:
```powershell
psql -X -v ON_ERROR_STOP=1 -f supabase/candidates/20261224180000_f2_eval_exit_by_duty.sql
```
Reversión (no borra autorizaciones ni salidas registradas):
```powershell
psql -X -v ON_ERROR_STOP=1 -f supabase/candidates/20261224180000_f2_eval_exit_by_duty.rollback.sql
```
La web no necesita cambios para usarlo.

## Recuperar una jornada de trabajo

1. Recargar e ingresar con la misma cuenta.
2. Elegir **la misma jornada** (el selector abre en la fecha de hoy).
3. «Consultar y recuperar». Vuelven asignaciones, pesadas, orígenes y confirmaciones guardadas.
4. Las posiciones de las listas y el chofer elegido vuelven solo en el mismo navegador.
5. Si aparece «Hay trabajo sin guardar de esta jornada», «Recuperar pendiente»; revisar y guardar. Solo se ofrece en la misma pestaña, a la misma cuenta y jornada, y si nadie guardó encima.
6. Si al guardar aparece «Resultado incierto», «Consultar recibo pendiente» antes de repetir nada.

Cerrar la pestaña pierde lo no guardado.

## Demostración local sintética (sin datos reales)

Con Docker Desktop en ejecución: `node scripts/qa/desEvalStack.qa.mjs --fun06 --serve` (ver las variables `DES_DEMO_*` al inicio de `scripts/qa/desStack/serve.mjs`). Crea contenedores desechables `des-eval-*`.

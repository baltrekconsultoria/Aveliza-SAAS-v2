# AVZ-PES-05 · instalación, preparación y recuperación

Paquete único con FUN-01, PES-03, FUN-04, FUN-04B, FUN-02 y FUN-04C (cierre ajustado). **Nada está instalado ni
publicado.** Cada paso requiere la autorización que corresponda a la evaluación compartida. Sustituye a PES-04.

## Contenido

| Carpeta | Uso |
|---|---|
| `evaluacion/` | Aplicación a publicar. |
| `compatible/` | Variante con las funciones nuevas apagadas. **No sirve como recuperación:** sin confirmación de camión no llega nada a Pesadas. |
| `sql/` | Instalador, preparación QA y candidatos SQL (instalación y reversión). |
| `MANIFEST.sha256` | Huellas de todos los archivos. |

## Orden

Primero el SQL, después la aplicación, en una misma ventana y sin usuarios registrando. La preparación de
compatibilidades (paso 3) se hace una sola vez, antes del recorrido.

### 1. SQL (desde `sql/`)

Requisito: la cadena DES y la de reparto ya instaladas (las que usa la versión publicada). Los candidatos lo
comprueban y se detienen si falta algo. Con las variables `PG*` del destino, rol `postgres` (sin superusuario):

```powershell
node scripts/ops/f2DesInstall.mjs --fun
```

```powershell
node scripts/ops/f2DesInstall.mjs --fun --apply --host $env:PGHOST
```

Orden que aplica:

1. `20261223100000` acreditación (FUN-04).
2. `20261223110000` preparación de exceso (FUN-04B).
3. `20261223120000` ajustes de carga (FUN-02).
4. `20261223130000` cierre ajustado (FUN-04C). Modifica el cierre de carga existente y guarda la definición anterior.

Si uno falla, revierte lo aplicado en esa ejecución. Si la aplicación responde que una función no está instalada
justo después, ejecutar `notify pgrst,'reload schema';`.

### 2. Aplicación (desde `evaluacion/`)

```powershell
npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects
```

Verificar que los archivos servidos coinciden con `MANIFEST.sha256`.

### 3. Compatibilidades QA (una vez por jornada)

La acreditación y los excesos solo ofrecen recepciones habilitadas expresamente por pedido, línea, categoría y
origen; nunca se infieren. El script solo registra esas relaciones: no crea permisos, sesiones ni inventario.

Condiciones que comprueba el script:

- El titular de la jornada tiene habilitación vigente.
- La recepción es sintética, en jabas y del producto indicado.
- **Cada línea tiene un límite registrado en los últimos 10 minutos.** Abrir los pedidos no lo registra: se registra
  cuando el titular **guarda una asignación** que incluye el pedido. Si falta una sola línea, no se guarda ninguna
  (`FUN04C_SCOPE_LINE_UNVERIFIED`).
- Cada línea lleva `approved: true`.

Archivo de aprobación, fuera del repositorio:

```json
{"owner":"<uuid>","day":"<AAAA-MM-DD>","siteId":"<uuid>","receipt":"<recepción>","product":"<producto>","approvalRef":"<referencia>",
 "authorizedLines":[{"orderId":"<pedido>","lineId":"<línea>","category":"<categoría>","originRowId":"<origen, si tiene>","approved":true}]}
```

`originRowId` debe coincidir con el origen guardado en la asignación; se omite cuando no tiene origen.

Secuencia:

1. El titular asigna los pedidos a sus camiones y pulsa **Guardar evaluación**, todavía **sin confirmar** los camiones.
2. En los 10 minutos siguientes se ejecuta el script. El archivo lleva solo líneas de pedidos incluidos en ese
   guardado.
3. El titular confirma los camiones y se pasa a Pesadas.

Si el plazo vence antes de confirmar, se cambia la asignación de los pedidos afectados y se guarda de nuevo. Con el
camión ya confirmado la planificación queda fija, por eso el script va antes.

Ensayo (no guarda nada), con PowerShell 7.3 o posterior:

```powershell
psql -v ON_ERROR_STOP=1 -v "args=$(Get-Content -Raw <json privado>)" -v apply=false -f scripts/ops/f2FunQaScopes.sql
```

Revisar la salida y, dentro del mismo plazo, aplicar:

```powershell
psql -v ON_ERROR_STOP=1 -v "args=$(Get-Content -Raw <json privado>)" -v apply=true -f scripts/ops/f2FunQaScopes.sql
```

Es idempotente. La recepción conserva su disponibilidad: el script no la aumenta. Después de este paso, ajustar,
preparar fuente, pesar, acreditar, emitir ticket, cerrar y dar salida se hace entero desde la aplicación.

## Lectura del cierre

Cada línea del cierre conserva `assigned` (planificación original), `loaded`, `difference` y `pending` (contra la
planificación) y añade `operationalTarget` y `targetDifference` (cargado menos objetivo). El motivo es obligatorio si
la carga difiere de la planificación o del objetivo. La pantalla muestra ambas diferencias; el chofer ve Programado,
Objetivo ajustado (cuando difiere) y Cargado. Los cierres anteriores a FUN-04C muestran el objetivo como
«No disponible».

## Recuperación

- **Aplicación:** volver a `fun01-3c76cf6`.

```powershell
npx --offline vercel@68.5.0 rollback dpl_D8SP8XtPe2HtEvKov8hbRGUf15CF --scope alexiscasasrs-projects
```

- **Límite de esa vuelta:** `fun01` no puede recuperar una jornada con un cierre en el que lo cargado coincida con la
  planificación y difiera del objetivo (lleva motivo sin diferencia, y esa versión lo rechaza). Solo ocurre tras usar
  ajustes. Sin ajustes, el cierre nuevo cumple las reglas anteriores. No se ejecutó la interfaz de `fun01` contra el
  SQL nuevo.
- **SQL (solo si hace falta retirarlo):** reversión en orden inverso (`130000`, `120000`, `110000`, `100000`,
  archivos `.rollback.sql`). Cada una se niega cuando ya existe su historial, y entonces se deja instalada:
  - `130000`: cualquier carga cerrada después de instalarlo (`FUN04C_CLOSURE_HISTORY_EXISTS`).
  - `120000`: ajustes registrados (`FUN02_HISTORY_EXISTS`).
  - `100000`: compatibilidades registradas (`FUN04_QA_SCOPES_EXIST`).

## Límites que conviene conocer antes de operar

1. El exceso se mide contra la planificación original, aunque se haya subido el objetivo: esas jabas piden fuente
   acreditada y motivo.
2. Con tickets emitidos, carga cerrada o salida autorizada ya no se ajusta.
3. Un ajuste incrementa la revisión guardada: hay que tener la evaluación guardada antes de ajustar.
4. Se mantienen: inventario productivo y balanzas físicas apagados, QA sintético, un dispositivo por ruta,
   correcciones y anulaciones deshabilitadas.

# AVZ-PES-05 · instalación, preparación y recuperación

Paquete único con FUN-01, PES-03, FUN-04, FUN-04B, FUN-02 y FUN-04C (cierre ajustado). Sustituye a PES-04.
**SQL instalado y aplicación publicada el 23/12; las compatibilidades QA (paso 3) siguen sin aplicar.**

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

## Paso administrativo pendiente y mejora propuesta (no implementada)

El único paso administrativo que queda por jornada es ejecutar el script de compatibilidades dentro de los 10 minutos
posteriores a que el titular guarde las asignaciones. Con los mecanismos actuales no se puede adelantar: los límites
solo se registran con la sesión del titular, al guardar o confirmar, y sustituirlos a mano anularía la verificación.

Cambio mínimo de servidor para quitarlo:

1. Una tabla privada de relaciones aprobadas (titular, jornada, pedido, línea, categoría, origen, recepción,
   referencia y vigencia), que el administrador carga una vez, en cualquier momento.
2. Un disparador sobre los límites de línea: cuando se registra el límite de una línea aprobada y vigente, inserta su
   compatibilidad, con las mismas comprobaciones de recepción sintética y habilitación que hace el script.

No añade funciones públicas, no cambia la aplicación ni usa credenciales en el navegador, y nunca relaciona por
nombre: solo activa filas aprobadas expresamente.

## Lectura del cierre

Cada línea del cierre conserva `assigned` (planificación original), `loaded`, `difference` y `pending` (contra la
planificación) y añade `operationalTarget` y `targetDifference` (cargado menos objetivo). El motivo es obligatorio si
la carga difiere de la planificación o del objetivo. La pantalla muestra ambas diferencias; el chofer ve Programado,
Objetivo ajustado (cuando difiere) y Cargado. Los cierres anteriores a FUN-04C muestran el objetivo como
«No disponible».

## Recuperación

- **Aplicación:** publicar `recuperacion-pes05-eee19c1` (tag `avz-pes-05-recuperacion`, huella del manifiesto
  `57534756a86eac36b2162d087e9bedd5d7ffff4297d2fc7216b587f288b4ee16`), desde su carpeta `evaluacion/`. Es FUN-01
  capaz de recuperar y cerrar cargas con objetivo ajustado.

```powershell
npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects
```

- **Límite de la recuperación:** no acredita pesadas nuevas ni ajusta cargas. En el cierre muestra un campo de motivo
  en cada línea; si el servidor lo pide, hubo un ajuste en esa línea.
- **No usar `fun01-3c76cf6` sin más:** no recupera una jornada con un cierre igual al plan y distinto del objetivo.
- **SQL (solo si hace falta retirarlo):** reversión en orden inverso (`130000`, `120000`, `110000`, `100000`,
  archivos `.rollback.sql`). Cada una se niega cuando ya existe su historial, y entonces se deja instalada:
  - `130000`: cualquier carga cerrada después de instalarlo (`FUN04C_CLOSURE_HISTORY_EXISTS`).
  - `120000`: ajustes registrados (`FUN02_HISTORY_EXISTS`).
  - `100000`: compatibilidades registradas (`FUN04_QA_SCOPES_EXIST`).

## Límites que conviene conocer antes de operar

- **Sin compatibilidades aplicadas no hay tickets:** el servidor no emite el ticket si una pesada no está acreditada.
  Una sola pesada sin acreditar bloquea el ticket de su cliente y, con él, el cierre. No pesar líneas no acreditables;
  si la carga supera la recepción, bajar el objetivo con un ajuste.

1. El exceso se mide contra la planificación original, aunque se haya subido el objetivo: esas jabas piden fuente
   acreditada y motivo.
2. Con tickets emitidos, carga cerrada o salida autorizada ya no se ajusta.
3. Un ajuste incrementa la revisión guardada: hay que tener la evaluación guardada antes de ajustar.
4. Se mantienen: inventario productivo y balanzas físicas apagados, QA sintético, un dispositivo por ruta,
   correcciones y anulaciones deshabilitadas.

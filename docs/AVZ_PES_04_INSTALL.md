# AVZ-PES-04 · instalación, publicación y recuperación

Paquete único con FUN-01, PES-03, FUN-04, FUN-04B y FUN-02. **Nada está instalado ni publicado.** Cada paso
requiere la autorización que corresponda a la evaluación compartida.

## Contenido

| Carpeta | Uso |
|---|---|
| `evaluacion/` | Aplicación a publicar. |
| `compatible/` | Variante con las funciones nuevas apagadas. **No sirve como recuperación:** sin confirmación de camión no llega nada a Pesadas. |
| `sql/` | Instalador, preparación QA y candidatos SQL (instalación y reversión). |
| `MANIFEST.sha256` | Huellas de todos los archivos. |

## Orden

Primero el SQL, después la aplicación, en una misma ventana y sin usuarios registrando. La aplicación nueva tolera
que falte el SQL (avisa que la función no está instalada), así que un SQL fallido no obliga a revertir la aplicación.

### 1. SQL (desde `sql/`)

Requisito: la cadena DES y la de reparto ya instaladas (las que usa la versión publicada). Los candidatos lo
comprueban y se detienen si falta algo. Con las variables `PG*` del destino, rol `postgres` (sin superusuario):

```powershell
node scripts/ops/f2DesInstall.mjs --fun
```

```powershell
node scripts/ops/f2DesInstall.mjs --fun --apply --host $env:PGHOST
```

Orden que aplica: `20261223100000` acreditación → `20261223110000` preparación de exceso → `20261223120000` ajustes
de carga. Si uno falla, revierte lo aplicado en esa ejecución. Solo crea funciones y tablas nuevas. Si la aplicación
responde que la función no está instalada justo después, ejecutar `notify pgrst,'reload schema';`.

### 2. Compatibilidades QA (antes de operar cada jornada)

La acreditación y los excesos solo ofrecen recepciones habilitadas expresamente por pedido, línea, categoría y
origen; nunca se infieren. En el JSON privado de la jornada (plantilla `f2DesQaSetup.example.json`, fuera del
repositorio) se añade dentro de `receipt`:

```json
"authorizedLines": [ { "orderId": "<pedido>", "lineId": "<línea>", "category": "<categoría>", "originRowId": "<origen o vacío>" } ]
```

`originRowId` debe coincidir con el origen guardado en la asignación; vacío cuando no tiene origen.

```powershell
node scripts/ops/f2DesQaSetup.mjs --config <json privado> --host $env:PGHOST
```

```powershell
node scripts/ops/f2DesQaSetup.mjs --config <json privado> --host $env:PGHOST --apply
```

El ajuste de carga no necesita preparación adicional: usa la habilitación de salida (`des_exit_scope`) del pesador
que esa misma preparación concede. La operación diaria (ajustar, preparar fuente, pesar, acreditar, ticket y salida)
se hace entera desde la aplicación.

### 3. Aplicación (desde `evaluacion/`)

```powershell
npx --offline vercel@68.5.0 deploy --prod --yes --scope alexiscasasrs-projects
```

Verificar que los archivos servidos coinciden con `MANIFEST.sha256`.

## Recuperación

- **Aplicación:** volver a `fun01-3c76cf6`.

```powershell
npx --offline vercel@68.5.0 rollback dpl_D8SP8XtPe2HtEvKov8hbRGUf15CF --scope alexiscasasrs-projects
```

- **Compatibilidad de `fun01` con el SQL nuevo:** los tres candidatos solo añaden objetos; con ellos instalados, el
  recorrido local de sesión, tickets, cierre, salida y entrega (`desEvalStack --setup`) pasa. Ese recorrido no incluye
  excesos; su guardado usa la misma función existente, que no cambia. No se ejecutó la interfaz de `fun01` contra el
  SQL nuevo. El SQL puede quedar instalado al volver a `fun01`, que no lo llama. Los ajustes registrados quedan
  guardados, pero `fun01` muestra la planificación original.
- **SQL (solo si hace falta retirarlo):** reversión en orden inverso (`120000`, `110000`, `100000`, archivos
  `.rollback.sql`). La de ajustes **se niega** si ya hay ajustes registrados (`FUN02_HISTORY_EXISTS`): en ese caso se
  deja instalada.

## Límites que conviene conocer antes de operar

1. **El exceso se mide contra la planificación original**, aunque se haya subido el objetivo: esas jabas piden motivo y
   fuente acreditada (regla del servidor).
2. **El cierre de carga compara contra la planificación original.** La pantalla concilia contra el objetivo y propone
   como motivo el del ajuste, pero el registro del servidor conserva `pendiente`/`diferencia` contra el plan, y el
   chofer ve como «Programado» el plan original.
3. Con tickets emitidos, carga cerrada o salida autorizada ya no se ajusta.
4. Un ajuste incrementa la revisión guardada: hay que tener la evaluación guardada antes de ajustar.
5. Se mantienen: inventario productivo y balanzas físicas apagados, QA sintético, un dispositivo por ruta,
   correcciones y anulaciones deshabilitadas.

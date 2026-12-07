# F2-LIVE.40A — preparación de entrega

Base `5da26e29db70d67cf3a75d1becccf5745765357e`, CI 47856916341. Publicación preoperativa acreditada por operador: `cb769917`, deployment `dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs`. Este incremento no cambia servicios ni publica. El SHA de esta versión es el commit que contiene este documento; los manifiestos lo registran explícitamente tras la compilación limpia.

## Diferencia funcional y aceptación

El ticket con incidencia, captura sin asignación o anulación sintética conserva las lecturas y ahora indica que sus totales originales no están conciliados. Sin incidencia los totales se conservan como estaban. No se implementa una corrección productiva ni se libera saldo por anulación. La prueba de navegador comprueba la etiqueta tras una anulación sintética.

| Vista / requisito | Estado de aceptación y alcance |
|---|---|
| Compras | Rutas y compras conectadas dependen de permisos vigentes y contrato acreditado; demo con guía, ajustes y recepción simulada. No acredita disponibilidad física. |
| Gestión y Grilla | Candidatos por jornada y detalle individual con restricciones existentes; cobertura y selectividad previa al detalle no acreditadas. M/H comercial y unidad se conservan sin conversión automática. |
| Asignación | Parcial, traslados, motivo e historial en memoria; no modifica pedidos reales. Las asignaciones pesadas permanecen protegidas. |
| Pesadas | Tres balanzas, tickets e incidencias simulados; conserva asignación y capturas durante sesión autorizada. No hay hardware ni movimientos productivos. |
| Revisión | Proyección común por asignación, pedido, camión y jornada; no constituye cierre, saldo comercial o disponibilidad física. |
| Correcciones/devoluciones | Solo comandos sintéticos definidos y aislados; contrato y efectos productivos pendientes. |

Imprescindibles para operación productiva: resolución de identidad y alcance por Data/TI, contratos selectivos de pedidos/compras/rutas, correspondencias y disponibilidad física, persistencia transaccional y autorización de operaciones, decisiones de Roberto sobre correcciones y cierre, pruebas conectadas individuales y aprobación. Los mecanismos de evaluación ya implementados no requieren reconstrucción. Mejoras cosméticas y sincronización completa no bloquean la revisión preoperativa, pero tampoco sustituyen dichos requisitos. No confundir un GO de evaluación con autorización productiva.

## Paquetes y preflight

Desde este worktree, con HEAD limpio y CI del SHA aprobado, ejecutar una sola vez por directorio nuevo:

```powershell
node scripts/qa/f2Live40APrepare.mjs
node scripts/qa/f2Live40ADemoPrepare.mjs
node scripts/qa/f2Live40APreflight.mjs
```

Crean `dist/f2-live40a-v2-connected` y `dist/f2-live40a-v2-demo`; abortan si existen. Los manifiestos registran SHA y SHA-256 de cada archivo público. La preparación conectada toma exclusivamente la clave publicable del artefacto histórico acreditado, no lee `.env.local`, comprueba configuración estática y ejecuta auditoría de módulos/patrones. La demo es independiente y sintética. El preflight verifica manifiestos, contenido permitido, hashes, CSP, ruta y auditoría; la búsqueda por patrones no demuestra ausencia absoluta de secretos. No borra otros directorios ni modifica el staging existente.

Demostración local sintética, sin credenciales ni datos reales:

```powershell
node node_modules/vite/bin/vite.js preview --config vite.f2-live22-demo.config.ts --outDir dist/f2-live40a-v2-demo/site --host 127.0.0.1 --port 4173 --strictPort
```

Abrir `http://127.0.0.1:4173/f2-live22-demo.html`. Mostrar guía 30, ajuste 25, demanda 30, distribución 25/faltante 5, asignaciones 15+10 y lecturas 8+4; distinguir cada magnitud de recepción y stock. Mostrar historial, incidencia y anulación sin afirmar conciliación. La evidencia conectada anterior de 01/12 es histórica y no acredita este SHA.

## Publicación y reversión: pasos posteriores, no ejecutados

Después de verificar CI, manifiesto, alcance, autorización y disponibilidad de la cuenta, preparar staging independiente y verificarlo. El script falla si el directorio existe y no lee/copía `.env.local`:

```powershell
node scripts/qa/f2Live40AStage.mjs --prepare
node scripts/qa/f2Live40AStage.mjs --verify
```

El nombre exacto aparece en `F2_LIVE40A_STAGE_VERIFIED` y es `../F2-LIVE-VERCEL/publicacion-40a-<primeros 7 caracteres del SHA>`. No reutilizar directorios anteriores ni añadir sus bundles con lectores generales. Antes de una publicación única se requiere autorización expresa para el SHA y una revisión del staging. Desde ese directorio:

```powershell
npx --offline vercel deploy --prod --scope alexiscasasrs-projects
npx --offline vercel inspect '<URL_UNICA_DEVUELTA>' --wait --timeout 3m --scope alexiscasasrs-projects
```

Volver al worktree y ejecutar `node scripts/qa/f2Live40APublicCheck.mjs`: consulta solo contenido público, comprueba hashes, MIME, CSP, rutas y archivos privados; exige preflight local previo. Confirmar `READY`, dominio y pantalla de autenticación en ventana nueva; registrar deployment ID. Si falla, detenerse sin redesplegar ni cambiar servicios. No efectuar lecturas comerciales sin autorización y alcance efectivos.

La reversión propuesta debe ser una decisión expresa tras comprobar que `dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs` sigue READY. Solo bajo esa autorización, desde el staging vinculado: `npx --offline vercel rollback dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs --scope alexiscasasrs-projects`, seguido de comprobación pública con el manifiesto histórico .36A y registro del resultado. `4b32538` tiene un defecto conocido de alcance y no es reversión automática. Ni el comando ni su disponibilidad actual han sido ejecutados o verificados en este incremento.

**Recomendación:** evaluación preoperativa condicionada a CI, preflight, aceptación y autorización de publicación; **NO-GO para operación productiva** hasta resolver los bloqueantes anteriores.

Antes del push se revisó el workflow de la rama candidata: ejecuta CI y no contiene despliegue. La inspección de metadatos del proyecto Vercel `avelizafase2` indicó que no tenía vínculo Git; no se modificó su configuración. Esta verificación no describe configuraciones externas ajenas al proyecto consultado.

# F2-LIVE.36A — estado local de alcance

Base: 428acb7227ce13ff1fcd33f253807382e83f315f; CI anterior 47711606074. Los cambios de este documento requieren certificación del commit que lo contiene. No están autorizados para publicación.

## Alcance y cambios

El operador informó que en el sitio estable la consulta del 01/12 obtuvo diez pedidos completos de diez confirmados orientativos, entre 270 candidatos; cobertura no acreditada. El reporte global devolvió 2381 filas totales y la primera página contenía fechas históricas, sin acreditar stock del 01/12. Las rutas no estaban visibles y sus concesiones estaban vencidas. El sitio estable no debe emplearse para repetir la evaluación por el defecto de consultas automáticas de otra jornada.

La candidata local comienza sin jornada y permite la consulta automática solo en vista activa y para el 01/12, previa selección explícita. El detalle debe devolver la misma fecha acreditada; la consulta de candidatos es orientativa y no constituye cobertura completa. Se deshabilitan la búsqueda manual y el respaldo sin fecha, la herramienta general T1, el reporte global de almacén y el lector general de pedidos. Compras consolidadas queda pendiente; T1 por jornada mantiene su control server-side de sesión y concesiones. Ninguna restricción de interfaz sustituye autorización de backend. La escucha de cambios de identidad continúa activa; no se convierte UND a JABAS.

## Verificación pendiente

Las pruebas sintéticas `f2AutomaticOrders`, `f2DaySupply`, `f2IntegratedOrders` y la continuidad adaptada `f2LiveContinuity` pasaron: cubren rechazo de otra fecha, respuesta tardía tras cierre de sesión, identidad, renovación, denegación individual, limpieza de asignaciones y tickets tras 403 y ausencia de conversión automática de aves a jabas. Las pruebas aisladas del lector general se conservan en `f2LiveVerifiedCandidates` y `f2SalesAuthBoundary`; además se comprueba que dicho lector no se monte en el recorrido acotado. Pasaron TypeScript, las regresiones locales históricas y el navegador sintético a 1366×768 y 1920×1080. La demo reconstruida pasó su recorrido sintético. La certificación CI corresponde solo al SHA que obtenga resultado favorable.

Después de certificar el commit exacto, `node scripts/qa/f2Live36APrepare.mjs` prepara un paquete nuevo en `dist/f2-live36a-connected` y un manifiesto con SHA y hashes. No lee `.env.local` ni modifica la carpeta vinculada. `node scripts/qa/f2Live36APreflight.mjs` comprueba hashes y configuración, en modo solo lectura. Los comandos no despliegan. La construcción `dist/f2-live36a-local-build2` se usó solo para comprobación y no es paquete publicable.

## Inventario conocido de dist

La compilación general anterior borró el contenido previo de `dist`. Se reconstruyeron desde 428acb7 `dist/f2-live35-connected` y `dist/f2-live35-demo`; el primero pasó auditoría y preflight. Sin manifiestos anteriores no se acredita igualdad byte por byte. Según documentación versionada, también se referenciaban `f2-live-9339bb5`, `f2-live11-evidencia`, `f2-live12-evidencia`, `f2-live15-evidencia`, `f2-live28-evidence`, `f2-live32-check`, `f2-live33-demo-check2`, `f2-live33-connected-check`, `f2-live33-evidence2`, `f2-live34-connected-final2`, `f2-live34-demo-reviewed`, `f2-live34-reviewed-evidence` y `f2-live34a-evidence-complete`; no están actualmente en este `dist`. La lista se basa en referencias documentadas y no demuestra que todos existieran inmediatamente antes del borrado. Deben buscarse copias independientes o regenerarse y etiquetarse como reconstrucciones.

La carpeta de publicación Vercel y el sitio estable no se modificaron. No se hicieron lecturas comerciales reales durante este incremento.

Existen paquetes independientes en `F2-LIVE-VERCEL` para 12d7c61, 21c854d, 31cbc84, 3f73b01, 4100a9e, 4b32538, 5dd6a69, 5f16dac, ab6fcb4 y fc86333. Su presencia no prueba que reemplacen las capturas u otros directorios de `dist` ni que correspondan al mismo hash que los elementos perdidos.

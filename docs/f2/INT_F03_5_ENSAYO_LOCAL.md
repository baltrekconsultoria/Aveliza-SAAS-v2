# INT-F03.5 — ensayo local sintético

Base `dd4a76cf766d20a653bafd26fdb6e34164272bdc`, árbol inicial `99b457d8cde4e3e978c48705297efdab142ad0c9`; no es handoff Data ni publicación. SP-12 NO-GO. Fuente de viaje, mapeo T1, conteo físico y cierre transaccional requieren acuerdo de Data. Las filas, identificadores y conteo del ensayo son sintéticos; la confirmación es en memoria y no cierra recepción ni afecta Balance. Se conserva el editor QA anterior separado de la tabla por viaje.

Para revisar el build local existente desde este worktree:

```powershell
.\node_modules\.bin\vite.cmd preview --config vite.qa.config.ts --host 127.0.0.1
```

Abrir la dirección local indicada por Vite. Para regenerar: `npm run lint`, `npm run build:qa-standalone`; no publicar el resultado. El worktree usa una unión local ignorada hacia las dependencias existentes de INT-F03.3. Se verificó con Vite 6.4.3 disponible, mientras Data declara 6.4.6: el build no certifica el lock de Data. Para reproducir en otro entorno usar dependencias compatibles con el lock autorizado, sin descargar sin autorización.

Pruebas offline: `node --import tsx src/features/warehouseT2/intF035.qa.ts`, `node --import tsx src/features/warehouseT2/warehouseT2WeighingHmi.qa.ts`, `node --import tsx scripts/qa/persist07FrontendRpc.qa.ts`, y `node scripts/qa/int-f03-5-browser.qa.mjs` tras el build. El último usa Edge local oculto, servidor loopback, CSP y bloqueo de resolución externa. Las capturas están en `evidencia-int-f03-5-local/`. El control y la igualdad del conteo son una simulación, no prueba de una fuente física o RPC real.

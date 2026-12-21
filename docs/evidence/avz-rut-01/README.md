# AVZ-RUT-01 · evidencia (datos ficticios)

- `rut01-1-ruta.png`: ruta y clientes en móvil (390 px), con estados por parada.
- `rut01-2-devolucion.png`: devolución con motivo, kg/aves/jabas y fotografía obligatoria, sin conexión.
- `rut01-3-operaciones.png`: cola con estados Pendiente / Rechazado / Sincronizado, hora del dispositivo, fotografías y «Reintentar».

Regenerar: `npx vite build --config vite.rut01-local.config.ts` y `npx tsx scripts/qa/rut01Evidence.mjs <carpeta>`, luego captura con Edge headless.

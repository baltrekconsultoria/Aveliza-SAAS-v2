# AVZ-INT-01 · evidencia (datos ficticios, sin servicios remotos)

Prueba de extremo a extremo: `npx tsx scripts/qa/f2Int01Des.qa.mjs` (pantallas reales en JSDOM; servidor simulado en `scripts/qa/desLocalServer.mjs`).
Las imágenes son fragmentos de esas pantallas con la hoja de estilos de `build:f2-live`.

- `1-cierre-sin-chofer.png`: cierre rechazado sin chofer; el motivo escrito se conserva.
- `2-exceso.png`: motivo y fuente acreditada del exceso.
- `3-ticket-servidor.png`: ticket con sede, módulo, correlativo e identificador devueltos por el servidor.
- `4-salida-autorizada.png`: carga cerrada con chofer T2 y salida autorizada.

El adaptador reproduce nombres, parámetros, respuestas, códigos, revisión e idempotencia del candidato `005e999`. No sustituye la certificación SQL: permisos, RLS, bloqueos y concurrencia reales no se prueban aquí.

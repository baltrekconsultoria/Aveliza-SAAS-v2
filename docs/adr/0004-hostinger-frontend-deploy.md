# 0004 — Frontend productivo desplegado como build estático en Hostinger

**Estado:** Aceptada, en uso (deployment real confirmado, no aspiracional).

## Contexto

`docs/ROUTING.md` documentaba originalmente una configuración de fallback SPA para Vercel (`vercel.json`), nunca implementada. El proyecto tampoco tiene backend Node en producción pese a que `express`/`server.js` aparecen en `package.json`.

## Decisión

El frontend se construye con `npm run build` (Vite) y el contenido de `dist/` se sube directamente a `public_html/` en Hostinger, con `.htaccess` resolviendo el fallback SPA. No hay despliegue en Vercel para el frontend productivo actual.

## Consecuencias

- El proceso de deploy es manual (subir archivos), con riesgos propios documentados en [docs/DEPLOYMENT.md](../DEPLOYMENT.md) (p. ej. un ZIP mal generado en Windows puede corromper la ruta `assets/`).
- Tres capas de caché a considerar tras cada deploy: navegador/PWA, Hostinger, CDN si está activo.
- Cualquier mención previa a Vercel en la documentación queda superada por este ADR y por `docs/DEPLOYMENT.md`.

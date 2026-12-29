# F2-LIVE.11 · Comparación y ejecución local

Las capturas de `dist/f2-live11-evidencia` utilizan identidad, pedidos y lecturas **sintéticos**, con red externa bloqueada. La referencia se compiló desde una extracción local de `bd68c50546b239f8acc8f5950177b058b156296a`. La banda de información de esa copia muestra el HEAD del repositorio contenedor, no el SHA del archivo exportado; la procedencia de los fuentes es el archivo Git indicado.

- R7 y candidato: `r7-camiones-sintetico.png` / `candidato-camiones-sintetica.png`, `r7-hoja-sintetica.png` / `candidato-grilla-sintetica.png`, `r7-pesadas-normal-sintetica.png` / `candidato-pesadas-normal-sintetica.png`, y los archivos `*-pesadas-pantalla-completa-sintetica.png`.
- R7 presenta las columnas y tarjetas de despacho más cerca de la parte superior. El candidato conserva navegación y avisos de sesión, de modo que sigue necesitando desplazamiento; se compactó su balance. No se restauraron zona, capacidad ni equivalencias sin fuente acreditada.
- El HMI conectado conserva la estructura visual y el modo de pantalla completa. Añade un panel de captura y una banda de tickets simulados con datos en memoria. Repesaje y registros avanzados siguen pendientes; no habilita hardware ni destinos QA como destinos reales.
- Las imágenes del funcional mencionadas en el encargo no estaban disponibles como archivos en esta sesión. Esta comparación usa la referencia R7 y la evidencia local indicada.

## Alternativa local conectada

Desde la raíz del candidato, con dependencias instaladas:

```powershell
npx --offline vite preview --config vite.f2-live.config.ts --outDir dist/f2-live-e26e3f9/site --host 127.0.0.1 --port 4173 --strictPort
```

Abrir `http://127.0.0.1:4173/`; detener con Ctrl+C. Se comprobó HTTP 200 para el artefacto certificado e26e3f9. Este servidor no reproduce las cabeceras ni redirects de Netlify.

No considerar esta copia como alternativa conectada completa: el preflight OPTIONS del lector individual desde `http://127.0.0.1:4173` devolvió **403 sin Access-Control-Allow-Origin**. Sus pedidos reales no podrán verificarse desde ese origen con la configuración actual. Otros servicios y el acceso de la identidad deben comprobarse por separado; no se modificaron permisos ni orígenes.

## Prueba sintética aislada

```powershell
node scripts/qa/f2LiveFocus.browser.mjs dist/f2-live11-synthetic dist/f2-live11-evidencia
```

La prueba ejecuta Edge local en modo oculto, bloquea red externa e intercepta las respuestas con datos sintéticos. La copia R7 de referencia se construyó en `dist/f2-r7-reference-src` y se capturó con `scripts/qa/f2ReferenceVisual.browser.mjs`; no representa una instancia conectada.

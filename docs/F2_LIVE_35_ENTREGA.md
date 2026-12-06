# F2-LIVE.35 — preparación de entrega

Base `2b170032527b5a6507243c0a3933b550ff74d11d`, CI `47690508172`. Versión publicada comunicada `4b32538`, deployment recuperable comunicado `dpl_BnHFfxkPauqNzFct2ZDj8oFo6jeE`. La disponibilidad actual de dominio y reversión debe revalidarse antes de publicar.

## Alcance

- **Conectado y sujeto a autorización:** login, lectura individual de pedidos verificados, rutas T1 concedidas y reporte Excel de stock. Las rutas son planificación; el reporte no acredita disponibilidad física. No existe una consolidación comercial ni cobertura completa acreditada. Las consultas de ventas y stock requieren autorización de alcance y prueba vigente con la identidad individual.
- **Acceso pendiente:** Data informa siete pares del 01/12 vencidos; TI debe cotejar y autorizar su renovación. La compra consolidada v1 está fijada al 02/12 y caducada; v2 no está instalada. Una consulta vacía no demuestra que no existan rutas ni que el acceso esté vigente.
- **Solo evaluación:** asignaciones, conciliación, pesadas y tickets simulados en memoria; la demo de cuatro vistas usa datos ficticios. La conciliación sintética permanece acotada y los cambios en distribuciones con pesadas están bloqueados.
- **Pendiente productivo:** programación persistente, autorización y conciliación server-side, equivalencias comerciales, densidad vigente y disponibilidad física. No presentar balance comercial como saldo operativo ni usar fixtures en el perfil conectado.

## Aceptación

Tras la autorización y renovación correspondientes, el operador inicia sesión con su cuenta individual, selecciona la jornada aprobada y comprueba rutas visibles y detalles autorizados; registra únicamente conteos, cobertura, errores y vigencia. P07 y stock se prueban por separado solo con sus alcances aprobados; en stock, los filtros operan sobre la página cargada. No enviar datos comerciales ni credenciales en el informe. El recorrido sintético de dos pedidos, dos camiones, pesada y conciliación está en `docs/F2_LIVE_34A_ACEPTACION.md`.

## Preparación y publicación posterior

Desde el worktree limpio y con el SHA certificado, ejecutar `node scripts/qa/f2Live35Prepare.mjs`. Construye `dist/f2-live35-connected/site` y un `manifest.json` externo al sitio; obtiene únicamente la clave pública ya incluida en el paquete estático publicado de referencia, sin leer `.env.local`. La comprobación busca patrones conocidos de secretos y fixtures y el build rechaza módulos demo; estas pruebas no prueban ausencia absoluta de información sensible. La demo separada se compila con `npm exec vite -- build --config vite.f2-live22-demo.config.ts --outDir dist/f2-live35-demo` y no se incorpora al sitio conectado.

`node scripts/qa/f2Live35Stage.mjs` efectúa solo preflight del directorio vinculado, configuración y hashes. No lee `.env.local`, no elimina archivos y falla si el contenido difiere del paquete `4b32538`. **Solo tras autorización expresa** volver a ejecutar el preflight, ejecutar `node scripts/qa/f2Live35Stage.mjs --apply`, cambiar a `../F2-LIVE-VERCEL/publicacion` y ejecutar `npx --offline vercel deploy --prod --scope alexiscasasrs-projects`. Verificar deployment READY, dominio, HTML, hashes, MIME, CSP, archivos privados y login; después realizar la aceptación con la identidad autorizada.

La reversión también modifica producción y requiere autorización: desde la carpeta vinculada, `npx --offline vercel rollback dpl_BnHFfxkPauqNzFct2ZDj8oFo6jeE --scope alexiscasasrs-projects`. Antes, confirmar que ese deployment sigue disponible y corresponde al punto estable; después, verificar dominio y versión. No ejecutar publicación ni reversión durante esta preparación.

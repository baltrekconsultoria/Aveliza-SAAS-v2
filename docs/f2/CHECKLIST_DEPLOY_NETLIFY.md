# Checklist de publicación — plantilla por entorno

Usar una copia para cada candidato. Registrar evidencia y responsable por control; marcar **no aplica** o **pendiente** cuando corresponda. Esta plantilla no autoriza despliegues ni sustituye los permisos del entorno.

## Identificación

- Versión NET:
- Fecha:
- Entorno: QA sintético / conectado protegido
- Responsable:
- Sitio Netlify / proyecto:
- Dominio principal:
- Commit:
- Build ID:
- SHA-256 del artefacto:
- Deploy ID candidato:
- Dominio o URL inmutable del candidato:
- Recurso JavaScript exacto:
- Recurso CSS exacto:
- Publicación anterior y Deploy ID:
- Punto de reversión y artefacto correspondiente:
- Dictamen: GO / NO-GO

## Referencia del entorno QA actual

Aveliza Fase 2 conserva estos enlaces como referencia del sitio QA sintético; no son valores predeterminados para otros entornos:

- Aplicación: https://avelizafase2.netlify.app/
- Build-info: https://avelizafase2.netlify.app/build-info.json
- Administración: https://app.netlify.com/projects/avelizafase2/deploys
- Última publicación confirmada por el operador: **NET-08-QA**, Deploy ID `6b09a92c27f5016e74ad7399`, código `7ec4db68f95bf0f91184b16fe74bc7d61a3d7205`. Referencia y artefactos en [INT-F03.7](INT_F03_7_NET09_RO.md#referencia-publicada-net-08-qa). No se acredita una prueba de reversión.

## Enlaces del candidato

Completar con los valores del sitio y despliegue autorizados; no asumir que coinciden con QA.

- Base inmutable: `<URL_CANDIDATO>`
- Build-info: `<URL_CANDIDATO>/build-info.json` cuando aplique
- HTML: `<URL_CANDIDATO>/index.html`
- JavaScript: `<URL_CANDIDATO>/<RECURSO_JS>`
- CSS: `<URL_CANDIDATO>/<RECURSO_CSS>`
- Administración del sitio: `<URL_ADMINISTRACION_SITIO>`
- Punto de reversión: `<URL_O_REFERENCIA_DEPLOY_ANTERIOR>`
- `netlify.toml` y `SHA256SUMS.txt`: verificar el comportamiento previsto para ese paquete; si se decidió no exponerlos, comprobar HTTP 404.

## A. Preflight común

- [ ] Versión publicada anterior y punto de reversión identificados y disponibles.
- [ ] SHA-256 del ZIP, manifiesto y archivos verificados.
- [ ] Build-info y recursos corresponden al commit y artefacto aprobados.
- [ ] Sitio, dominio y entorno de destino autorizados; sin credenciales privadas en el artefacto.
- [ ] Restricciones, responsables y criterios de parada acordados.

## B. Deploy borrador

- [ ] Deploy Ready; sitio, dominio candidato y Deploy ID corresponden al alcance autorizado.
- [ ] Dominio principal anterior intacto; sin recompilación no prevista.
- [ ] Funciones alojadas y protección de acceso acordes al alcance del entorno.

## C. Recursos y cabeceras comunes

- [ ] HTML: HTTP 200; `index.html` con `Cache-Control: no-store`.
- [ ] JavaScript y CSS identificados: HTTP 200 y MIME correctos.
- [ ] Archivos de configuración y manifiestos tienen la exposición prevista.
- [ ] CSP efectiva acorde al entorno y aplicada por el hosting.
- [ ] `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer` verificados.
- [ ] Solicitudes de red observadas y acordes al alcance aprobado.

## D. Pruebas funcionales comunes

- [ ] Cambios y regresiones de módulos afectados verificados.
- [ ] Cero y datos desconocidos diferenciados; incidencias y pruebas no aprobadas documentadas.
- [ ] Sin operaciones fuera del alcance autorizado.

## E. Controles del standalone QA sintético

- [ ] Datos exclusivamente inventados y separación del entorno conectado.
- [ ] CSP efectiva con `connect-src 'none'`.
- [ ] Sin Auth real, servicios operativos, fallback conectado ni persistencia real.
- [ ] Se verificó navegación estática sin conexiones externas.

## F. Controles del entorno conectado protegido

- [ ] Supabase Auth real mediante identidades individuales y configuración autorizada; origen y redirecciones aprobados.
- [ ] Autorización efectiva de servidor y alcance por recurso confirmados; perfiles permitido y denegado comprobados.
- [ ] Contrato mínimo instalado y aprobado; transporte limitado a campos autorizados, sin depender de ocultar columnas en frontend.
- [ ] CSP efectiva restringida a los orígenes autorizados para el entorno; red y presupuesto de solicitudes comprobados, incluidos Auth y preflights.
- [ ] Sin fallback silencioso a fixtures ni mezcla de datos reales con operaciones simuladas.
- [ ] Cambio o cierre de sesión limpia la información visible; sin escrituras ni persistencia no autorizadas.
- [ ] Configuración pública, permisos, identidad y datos de prueba autorizados para el entorno específico; sin secretos en frontend.

## G. Publicación y cierre

- [ ] Autorización de promoción obtenida.
- [ ] Publicado el mismo Deploy ID verificado; build-info del dominio final correcto.
- [ ] Comprobación funcional posterior y comunicación al responsable funcional.
- [ ] Checkpoint, limitaciones y punto de reversión documentados.

## Observaciones

- Pruebas pendientes:
- Incidencias:
- Limitaciones:
- Siguiente incremento:

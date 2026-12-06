# F2-LIVE.34 — candidata de revisión

Base `54b29ed2bc70d099152158badd113a0fa36f6bf1`, CI anterior `47681575095`. Versión publicada comunicada `4b32538`. Este incremento no publica ni instala servicios.

## Recorrido sintético

En `src/f2Live22Demo/synthetic-commands.mjs`, `conciliateSyntheticUnweighed` realiza una transición en memoria: actualiza asignación, distribución, vínculo e historial en una revisión; preserva demandas y lecturas. Si una entrada es inválida u obsoleta, no entrega estado parcial. Una asignación o distribución con pesada permanece bloqueada. Un conflicto abierto bloquea programación y redistribución ordinarias; no se cierra al alcanzar déficit cero ni al introducir otra capacidad. Son controles exclusivamente sintéticos.

El alcance es deliberadamente parcial: una ruta y un vínculo por distribución, reducciones parciales sin cancelación y sin tocar una distribución relacionada con una pesada. No hay reprogramación entre proveedores, recuperación confirmada, fuente externa versionada, concurrencia, autenticación o persistencia reales. Los bloqueos son conservadores: mientras haya conflicto se impiden globalmente las operaciones ordinarias de programación, redistribución y ajuste. El campo de capacidad es un valor introducido en el ejemplo, no disponibilidad física. La propuesta se remitió a Data para revisión.

La Grilla sintética permite seleccionar la asignación, introducir capacidad y reducción de ejemplo y ver revisión y déficit. La alerta compartida de las cuatro vistas no usa una presencia anterior como cobertura mientras exista conflicto. Tras revisión de Data, el margen derivado de carga ajustada aparece como no utilizable durante un conflicto, sin presentarlo como saldo disponible. El perfil conectado conserva la unidad y componentes comerciales originales, añade procedencia disponible y señala categoría/equivalencias no acreditadas. No se agregaron fuentes ni se habilitó distribución productiva.

## Comprobaciones y aceptación

- `node scripts/qa/f2Live34Conciliation.qa.mjs`: dos pedidos y camiones, pesada y sobrepesada conservadas, conciliación parcial y final, conflicto abierto, recuperación sin restauración, rechazo atómico y bloqueos; pasa en datos sintéticos.
- Regresiones de los modelos sintéticos anteriores, tipo focalizado y pruebas de Grilla pasaron. La compilación conectada `dist/f2-live34-connected-final2` mantiene barrera contra módulos sintéticos. La demo `dist/f2-live34-demo-reviewed` pasó el recorrido de navegador a 1366×768 y 1920×1080, incluida la etiqueta de conflicto; capturas en `dist/f2-live34-reviewed-evidence`. Son artefactos locales de prueba, no autorización de publicación ni prueba de sesión real.
- Para revisión local, ejecutar `npm exec vite -- --config vite.f2-live22-demo.config.ts --host 127.0.0.1` y abrir `/f2-live22-demo.html`. Son datos ficticios. Activar el permiso simulado, crear dos pedidos/distribuciones y asignaciones en Grilla/Asignación, confirmar presencia sintética y registrar una pesada. En Grilla, elegir la otra asignación sin pesada, introducir capacidad inferior al compromiso, reducción parcial y motivo; comprobar una nueva revisión, pesada conservada y conflicto abierto en las vistas. Probar que la asignación pesada se rechaza.

## Límites conectados y siguiente acción

Data confirma Compras v1 fijada al 02/12 y caducada; rutas del 01/12 requieren vigencia, P07 y reporte de stock requieren revalidación individual. No se presumen concesiones ni cobertura ni se reinterpretan datos PBIP como disponibilidad. Las lecturas y operaciones dependen de permisos server-side existentes; la persistencia y equivalencias siguen deshabilitadas sin contrato certificado.

Solicitar a Data revisión del comando, especialmente fuentes/versiones de ruta, reducción en distribuciones compartidas, liberación total, bloqueo por recurso, recuperación y cierre. Obtener CI del SHA correspondiente y no publicar ni instalar sin autorización expresa.

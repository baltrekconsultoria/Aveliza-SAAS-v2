# Balanza física en Pesadas: conexión preparada y prueba breve

Estado: **implementado y probado con conector simulado; no activado, no publicado con la opción física y sin prueba con hardware**.

## Reutilizado
- Lectura TCP: `LocalTcpReadonlyScaleProvider` (HW01), sin cambios.
- Captura supervisada: `hardwareQaTrial.ts` y su prueba (HW02, tomados de `feat/phase2-hw05b-state-diagnostics-qa`), sin cambios: 6 lecturas, 4 s, dispersión 0,2 kg, confirmación visual y rearme con descarga a cero. Son umbrales de ensayo, **no** certifican estabilidad.
- Recuperación: el guardado y la recuperación de evaluación existentes; diagnóstico `tools/hardware-connector/hw05b/Leer-Estado-HW05B.ps1` (solo informa, requiere HW05B; con HW03 lo indica y termina).

## Conexión
- Opción de compilación `VITE_F2_PHYSICAL_SCALE=1`: muestra el panel «Balanza física» en Pesadas y añade `http://127.0.0.1:18768` a `connect-src`. Sin ella (publicación actual) no hay panel ni permiso.
- Cada captura queda con `source: hardware` y evidencia (`stability: not_verified`, confirmación, hora de lectura, muestras, dispersión), y se muestra como «PESADA FÍSICA» / «kg físicos».
- Candidato de servidor `20261215240000` (aplicado el 15/12, sin habilitaciones físicas): acepta capturas físicas solo con habilitación individual vigente en `f2_eval_private.hardware_scope` (se instala vacía) y verifica destino Bambúes de cada origen nuevo con `route_supply`. Prueba: `tests/f56a1/evaluation_physical.sql`.

## Antes de la prueba (TI/Data)
1. Fecha, operador y PC Windows con Avicola5 y el conector (versión instalada por confirmar).
2. **El conector HW03 solo admite el origen del sitio QA de Hostinger.** Para leer desde `https://avelizafase2.vercel.app`, TI debe permitir ese origen en el conector instalado. Su código no está en este repositorio (se entregó como ZIP). Sin ese cambio el panel mostrará «sin conexión».
3. Autorización para: publicar con la opción física y crear la habilitación del operador para la jornada de prueba.

## Prueba (15 minutos, una balanza)
1. Abrir la app en la PC de la balanza; permitir el acceso a la red local si el navegador lo pide.
2. Con una asignación seleccionada, comprobar que el peso coincide con el indicador.
3. Con carga fija: confirmar, registrar con jabas y tara. Comprobar que no permite repetir sin descargar.
4. Guardar la evaluación, recargar, «Consultar y recuperar»: la pesada física sigue diferenciada.
5. Detener el conector: el panel debe quedar «sin conexión» y sin botón. Volver a arrancarlo según el procedimiento de TI (no reconecta solo).

Detener la prueba si el peso mostrado no coincide con el indicador o Avicola5 deja de recibir lecturas.

## Vuelta atrás
1. Publicar de nuevo sin `VITE_F2_PHYSICAL_SCALE` (desaparecen panel y permiso local).
2. Poner `revoked_at` a la habilitación en `hardware_scope`: no se aceptan capturas físicas nuevas; las guardadas se conservan diferenciadas.
3. Restaurar el origen permitido anterior en el conector. No se toca Avicola5 ni se generan movimientos.

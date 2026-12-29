# F2-LIVE.33 — conciliación de evaluación y cobertura

Base local `e12595025616509c2ff1f6008163aa3691bc076f`. Versión publicada comunicada `4b32538`. Este incremento no habilita servicios ni operaciones comerciales conectadas.

El modelo de `labs/f2-live32a-conciliation` conserva lecturas excesivas como incidencia, permite ensayar ajustes de partes no pesadas con permisos y bloqueos sintéticos, mantiene historia inmutable en memoria y separa recuperación de capacidad y confirmación simulada. La capacidad inferior a lo pesado es inconsistencia; ninguna lectura se borra. Los bloqueos sintéticos de día, lista y movimientos posteriores persisten. Esto no acredita permisos, disponibilidad física ni la fuente real.

Las cuatro vistas de la demo comparten una proyección de cobertura. El ejemplo 25 asignadas / 10 pesadas / 20 de capacidad muestra 15 pendientes, 10 cubiertas y 5 sin cobertura solo cuando se marcan explícitamente los supuestos sintéticos: un recurso y unidad, pesadas incluidas en asignación y capacidad, y sin otros compromisos. Ante vínculos ambiguos, datos faltantes, excesos, devolución o corrección, muestra desconocido o revisión. No es saldo ni stock real. La barrera del build conectado rechaza tanto el módulo demo como el modelo sintético de laboratorio.

El ajuste tras pesada **todavía no está integrado en la demo**: el estado original bloquea esa operación y el modelo de laboratorio no actualiza sus vínculos ni historial. Data propone un comando canónico; hasta acordarlo y probarlo se mantiene la guardia existente. La confirmación del Pesador ante recuperación sigue siendo una propuesta funcional, no una autorización real.

## Evidencia local

- Diez pruebas del modelo y cuatro del adaptador; 47 regresiones sintéticas previas y `f2Live22Model.qa.mjs` pasaron.
- Compilaciones de demo y perfil conectado pasaron en `dist/f2-live33-demo-check2` y `dist/f2-live33-connected-check`. Son artefactos locales de comprobación, no certificados para publicar.
- Recorrido sintético de navegador pasó a 1366×768 y 1920×1080, con evidencia en `dist/f2-live33-evidence2`. No acredita recorrido conectado ni datos reales.
- `npm run lint` global agotó los 4 GB de heap de Node en este equipo; no se presenta como aprobado. El workflow de CI incluye las nuevas pruebas, pero su resultado debe comprobarse por SHA.
- El primer CI de F33 (`47680995786`, SHA `97538f6`) detectó errores de discriminación de tipos en el adaptador; se corrigió su declaración de retorno y la comprobación TypeScript focalizada de `src/f2Live22Demo/main.tsx` pasó. Es necesario certificar el nuevo SHA; el resultado del primero no se traslada al segundo.
- A partir de la revisión de Data, el modelo bloquea cualquier cambio de una asignación con pesadas y no confirma una recuperación si persiste una incidencia de sobrepesada. Las lecturas se conservan; los cambios de otras asignaciones sin pesar siguen sujetos a bloqueos y permisos simulados.

## Contrato y pendientes

El contrato PBIP de Data separa demanda/unidad original, equivalente decimal y densidad/procedencia, compra única, rutas, distribución, asignación, pesadas, pendientes, balance comercial, saldo operativo y disponibilidad física. `compra + stock - venta` es balance analítico y no descuenta asignaciones; no es saldo operativo. No se activan equivalencias ni conversiones reales, ni se redondean equivalentes para generar jabas físicas. Categoría por línea, Brasa, cero acreditado y desconocido conservan su distinción.

Pendiente integrar el comando canónico con Data, definir semántica de disponibilidad, permisos/revalidación, unidad y vigencia de conversión, y probar con fuentes acreditadas. Compra v2, JWT/RLS y persistencia no están certificados. No instalar ni publicar sin autorización expresa.

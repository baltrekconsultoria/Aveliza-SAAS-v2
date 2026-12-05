# F2-LIVE.28 — matriz de aceptación y prueba

Base: candidato 2390e127f623f992ff2c3f601482941e3944e353, CI 47562698519 aprobado. La versión publicada conocida sigue siendo 4b32538; los cambios de este incremento no están publicados. Las capturas comparativas de `dist/f2-live28-evidence/1366` y `dist/f2-live28-evidence/1920` usan respuestas e identidad sintéticas, sin red externa. La demo separada usa únicamente datos ficticios. Ninguna evidencia constituye validación conectada con Alexis ni recepción, existencia o despacho real.

| Requisito de Roberto | Estado | Evidencia y límite |
|---|---|---|
| Acceso a cuatro vistas | Conectada, sujeta a permisos | La navegación admite administrator y net09_viewer. NET-09 y stock tienen barreras específicas; P07 mantiene una política previa de lectura administrativa por rol sin filtro de alcance individual, pendiente de revisión de Data. Alexis aún no tiene alcance individual acreditado ni smoke. |
| Compras y rutas T1 por jornada | Conectada parcialmente / bloqueada | NET-09 existente lee rutas concedidas; las concesiones de evaluación vencieron. Compras consolidada anterior está restringida y vencida; v2 no está instalada. No se infiere relación línea-ruta-tráiler. |
| Ajuste de guía, recepción y tipo de jaba | Sintética / bloqueada conectada | La demo conserva historial de ajustes y separa presencia y recepción; el frontend conectado no escribe ajustes ni acredita recepción o stock. Adjunto sin almacenamiento conectado. |
| Grilla: demanda, M/H, proveedor y zona | Lectura parcial conectada / distribución sintética | El lector de pedidos verifica cada resultado y muestra componentes conocidos; faltan equivalencias, zona y elegibilidad M/H certificadas. La redistribución es solo fixture con equivalencia explícita. |
| Asignación por zona, pedido y camión | Sintética / parcial conectada | El tablero conectado conserva asignaciones de evaluación, arrastre, ajustes y M/H en memoria. Agrupación por zona y acciones completas dependen de datos acreditados; referencias y capacidades de camión no se inventan. |
| Pesadas: tres balanzas y secuencia | Sintética sobre pedidos autorizados | HMI reutilizado con tres lecturas simuladas, selección de asignación y tickets en memoria. No hay hardware ni ejecución física conectados; origen físico no acreditado. |
| Listas cliente/producto, programado y registrado | Sintética sobre asignaciones | Se muestran asignaciones antes de capturar y se navega más allá de siete posiciones. No se declara que estas posiciones sean listas productivas persistidas. |
| Cross-docking, devolución y anulación | Sintética / bloqueada conectada | La demo exige presencia ficticia para salida directa, separa solicitud y devolución pesada, y conserva original. No calcula stock ni acredita conciliación real. |
| Persistencia, permisos y conflictos | Preparada para integración / bloqueada | Existe frontera deshabilitada y ciclo local de revisión; no hay contrato server-side de escritura certificado ni pruebas conectadas de revocación para estas operaciones. |
| Reglas de listas, cierre, devolución y equivalencias | Pendiente de definición o certificación | Data debe acreditar cierre, autorización, saldo físico y relación de claves; no se asume el significado de marcas ni equivalencias por nombres. |

## Comparación visual directa

La referencia funcional del paquete muestra Grilla tipo Excel agrupada por zona y proveedor (`word/media/image1.png` y `image2.png`), el tablero táctil de cuatro paneles (`image3.png`) y las dos configuraciones R4a/R4b de Pesadas (`image4.png` y `image5.png`). Compras no tiene maqueta previa específica.

La candidata conserva cuatro áreas de Asignación y el HMI de tres balanzas y siete posiciones, pero sus datos conectados no cubren las agrupaciones y relaciones de la referencia. Frente a R4a/R4b, el HMI mantiene lecturas, contexto y secuencia; los controles y posiciones son de evaluación, la fuente física y la ejecución no están conectadas y no se han reproducido marcas amarillas sin regla. El panel ahora permite seleccionar asignaciones, ver jabas programadas y registradas y recorrer posiciones adicionales. El modo de enfoque evita desplazamiento general; las tarjetas extensas permiten desplazamiento propio.

## Prueba reproducible para el operador

Desde la raíz del candidato, con dependencias ya instaladas, para la **demo exclusivamente sintética**:

```powershell
node node_modules/vite/bin/vite.js --config vite.f2-live22-demo.config.ts --host 127.0.0.1 --port 4178 --strictPort
```

Abrir `http://127.0.0.1:4178/f2-live22-demo.html` y detener el servidor con Ctrl+C. La URL respondió HTTP 200 en la comprobación local. En «Controles de evaluación simulados», activar el permiso de ejemplo; no es un permiso real. En Compras ajustar 30 a 25 con motivo. En Grilla distribuir 25 de la demanda ficticia de 30 y observar faltante 5; probar la redistribución entre rutas ficticias y restaurar la primera. En Asignación ingresar dos camiones de ejemplo y asignar 15 y 10. En Compras confirmar presencia **simulada** de 25. En Pesadas seleccionar asignaciones, introducir jabas y tara y capturar 8 y 4 con balanzas simuladas estables; revisar listas, totales y retorno a vistas anteriores. La solicitud de devolución no repone saldo; una devolución pesada de ejemplo permanece pendiente de conciliación. Todo se pierde al recargar.

Para reproducir la comparación automatizada del perfil conectado con respuestas sintéticas, compilar primero el perfil F2 con configuración sintética aprobada y ejecutar `node scripts/qa/f2LiveFocus.browser.mjs <directorio-build> <directorio-evidencia> 1366 768` y repetir con `1920 1080`. El script bloquea conexiones externas e intercepta las respuestas; no valida permisos reales. No usar el origen local como prueba conectada sin autorización CORS explícita.

La validación con datos reales requiere el despliegue de un SHA autorizado, una identidad y concesiones vigentes, y los contratos de Data. El operador deberá probar login, alcance y denegación, jornada, pedidos completos y el recorrido autorizado; hasta entonces no se considera aceptado el flujo conectado completo.

# Aveliza F2 · Revisión visual del ciclo B3-B MOCK

## Iniciar desde PowerShell

Ejecutar desde la raíz de `Aveliza-SAAS-v2-r7-integrated-qa`. Usar una terminal por compilación. Abrir la URL indicada y detener el preview con Ctrl+C.

```powershell
$env:QA_DISPATCH_EXPERIMENT = '1'
node node_modules/vite/bin/vite.js build --configLoader runner --config vite.qa.config.ts --outDir dist/dispatch-b3b-e2e/experimental
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación QA experimental' }
node node_modules/vite/bin/vite.js preview --configLoader runner --config vite.qa.config.ts --host 127.0.0.1 --port 4184 --strictPort --outDir dist/dispatch-b3b-e2e/experimental
```

Abrir **http://127.0.0.1:4184/**. En **Tablero de despacho**, debajo del tablero de cuatro columnas, abrir **Ciclo de despacho B3-B · MOCK**. Recargar o salir de la pestaña reinicia la sesión B3-B. Colapsar el panel conserva su estado mientras siga montado.

```powershell
$env:QA_DISPATCH_EXPERIMENT = '0'
node node_modules/vite/bin/vite.js build --configLoader runner --config vite.qa.config.ts --outDir dist/dispatch-b3b-e2e/standard
if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación QA estándar' }
node node_modules/vite/bin/vite.js preview --configLoader runner --config vite.qa.config.ts --host 127.0.0.1 --port 4183 --strictPort --outDir dist/dispatch-b3b-e2e/standard
```

Abrir **http://127.0.0.1:4183/** para revisar **Norte, Centro y Sur** y la asignación de etapa A. El control B3-B solo aparece en el experimental. Los datos B3-A, B3-B y los pedidos de etapa A pertenecen a escenarios distintos.

## Guion con datos MOCK

1. Elegir **B3B-01 · Gallina Roja**, línea **L01**, **Pedido completo** y **Camión 01 · Ana QA**. Revisar 25 UND, densidad programada 11, densidad aplicada 12, 3 jabas calculadas y capacidad 6. Confirmar. La existencia sigue en 30, con 25 reservadas y 5 disponibles.
2. Cambiar a **B3B-02** y solicitar **6 UND**. El saldo compartido muestra insuficiencia y conserva el 6. Volver a **B3B-01** para continuar con la carga seleccionada. B3B-03 incluye líneas distintas de Pollo Hembra en UND y Gallina Doble en JABAS. B3B-04 muestra saldo desconocido.
3. Cerrar la carga. El deshacer sigue disponible. Marcar **Aplicar permiso de salida MOCK** y autorizar. El manifiesto queda fijado y se explica el bloqueo del deshacer. **Reintentar última transición** conserva el mismo estado.
4. Registrar salida física. La existencia baja a 5, la reserva pasa a cero y el disponible sigue en 5.
5. Registrar devolución parcial de **3 UND** con motivo **Cliente simulado**. La existencia queda en 5 mientras espera recepción. Acreditar recepción en almacén. El físico y el disponible suben a 8 y el pendiente B3B-01 queda en cero. El formulario también admite devolver todo el remanente del manifiesto.
6. Elegir **B3B-02** y solicitar **9 UND**. Pulsar **Simular recepción de 12 UND**. El físico sube a 20, aparece el cambio de versión y se conserva la cantidad. Pulsar **Revisar saldos B3-B** para habilitar la confirmación.
7. Recargar. En modo táctil, elegir **Camión 02 · Luis QA**, digitar **25** en el teclado y comprobar la advertencia de 1 jaba de sobrecarga. Cancelar el borrador. Volver a digitar, aceptar la sobrecarga y confirmar. Cerrar, deshacer y cancelar la carga. El físico vuelve al valor inicial de 30 con cero reservadas.

## Prueba Chrome y evidencia

Después de compilar, ejecutar por modalidad el comando local que sigue. El arnés usa Chrome instalado y un origen loopback. `QA_CHROME_PATH` admite la ruta de un binario Chromium alternativo cuando Chrome no está en su ruta habitual.

```powershell
$env:QA_DISPATCH_EXPERIMENT = '1'
$env:QA_BOARD_BUILD = 'dist/dispatch-b3b-e2e/experimental'
$env:QA_BOARD_EVIDENCE = 'dist/dispatch-b3b-e2e/chrome-experimental'
node scripts/qa/dispatch-touch-browser.qa.mjs
```

Para repetir estándar, usar `0`, `dist/dispatch-b3b-e2e/standard` y `dist/dispatch-b3b-e2e/chrome-standard`. El arnés repite zona, arrastre y asignación contextual. La modalidad experimental añade ambos recorridos B3 y comprueba que los pedidos A se conservan y que el prototipo carece de almacenamiento persistente.

Capturas locales, en el directorio de evidencia experimental:

- `b3b-escritorio-reserva.png` y `b3b-escritorio-autorizada.png`.
- `b3b-escritorio-devolucion-registrada.png` y `b3b-escritorio-devolucion-recibida.png`.
- `b3b-tactil-sobrecarga.png` y `b3b-tactil-carga-cancelada.png`.

## Alcance funcional

La reserva y preparación se publican juntas en memoria. B2 mantiene recibos y pendientes, y el inventario mantiene existencia física. El ciclo de salida y devolución aplica las transiciones sobre esos mismos modelos. Cada reserva prepara una carga MOCK con una pareja vigente de camión y chofer y una ventana sintética. El pedido completo puede abarcar varias líneas. La UI distingue almacén elegible de temporal excluido como política de esta fixture.

Para uso operativo siguen pendientes el permiso real de salida, el tratamiento entre autorización y partida, la evidencia de recepción y la elegibilidad de temporal. La integración es apta para revisión funcional con el escenario simulado. [Contrato del ciclo MOCK](WAREHOUSE_T2_F2_B3B_DISPATCH_CYCLE_MOCK.md)

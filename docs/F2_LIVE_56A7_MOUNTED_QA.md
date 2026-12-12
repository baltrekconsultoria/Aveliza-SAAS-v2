# F56A.7 — QA montado y correspondencia comercial

La demo existente incorpora, solo cuando se sirve desde `127.0.0.1:4186`, un panel de persistencia QA conectado al escritor y lectores F56A.6 en PostgreSQL desechable. La fixture tiene identidad y permisos simulados, una demanda ficticia de Cantidad en JABAS, una línea de ruta ficticia y dos camiones `QA-A`/`QA-B`. La selección de la línea es explícita y queda incluida en la revisión. Es una propuesta funcional de selección manual, pendiente de Roberto: no prueba compatibilidad comercial ni resuelve selección múltiple, M/H o destinos reales.

La prueba server-side QA verifica las referencias T1 y que las asignaciones no superen la distribución, pero todavía no acredita límites acumulados frente a demanda o capacidad, equivalencias comerciales ni permisos productivos. Los componentes M/H no forman parte de este escenario. El panel guarda distribución y asignaciones, recupera la revisión tras recargar y conserva un journal en sessionStorage para consultar el recibo antes de enviar otra operación si se perdió la respuesta. Rechaza guardar sin selección, después de una pesada simulada, con más de una demanda o camiones no previstos. Los ajustes de compra, presencia, pesadas y tickets de la demo no se guardan en esta prueba: son simulados en memoria y se pierden al recargar. Una respuesta tardía no debe sobrescribir cambios posteriores. No es Auth real, instalación, permiso productivo, recepción ni despacho físico. El SQL QA contiene grants y políticas amplias intencionales; jamás aplicar a un entorno alojado.

Identidad: el mapeo de Graph está en `src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts` y el DTO de ruta en `src/f2Live/routeSupplyCandidate.ts`. Data confirmó que el adaptador de origen asigna `item.id` Graph a la cabecera y al detalle. El lector vincula actualmente por `Title` literal con controles de unicidad, cliente, páginas y versiones; no está certificado como FK estable. NET09 devuelve `routeId`, `routeLineId`, `purchaseOrderId`, `purchaseOrderItemId`, versión y destino. No existe unión individual certificada entre línea de venta y compra/ruta. La propuesta del operador es selección explícita de una o más líneas con validación, cantidades, versiones y trazabilidad server-side; Roberto aún debe aprobar compatibilidad, selección múltiple, partición M/H, límites y desconocidos. Data debe acreditar relación detalle-cabecera y catálogos/identidades, unidad y vigencia. Bambúes, Trapiche e Ica nunca se resuelven por nombres de clientes.

Pruebas locales: PostgreSQL 18 en `f56a7qa`/58492 con roles simulados, navegador Edge 1366×768 y 1920×1080, guardado de 25 y asignaciones 15+10, journal y recibo tras recarga, selección obligatoria y capturas simuladas 8+4. La regresión previa 30→25→30/25/5→15+10→8+4 pasó en el perfil de demo sin QA. Build conectado aislado analizado: sin panel QA, ruta `__f56qa` ni fixture de ruta. TypeScript PASS. CI del SHA que contenga este cambio debe verificarse.

## Cómo revisar en este equipo

El clúster y build son exclusivamente ficticios. Abrir PowerShell en el worktree `Aveliza-F56A4-20261212`. Si el clúster está detenido y el puerto 58492 está libre:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D 'C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\f56a7-isolated-pg' -l 'C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\f56a7-isolated-pg\server.log' -o '-p 58492 -h 127.0.0.1' start
$env:F56_QA_PSQL='C:\Program Files\PostgreSQL\18\bin\psql.exe'
node scripts/qa/f56a7LocalServer.mjs 'C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\F56A7-demo-5-20261212'
```

Abrir `http://127.0.0.1:4186/`. En Compras habilitar permiso simulado y ajustar la guía 30 a 25; en Grilla distribuir 25; en Asignación utilizar QA-A/QA-B y 15/10. En el panel de persistencia seleccionar la línea ficticia y guardar. Tras recargar, se recuperan solo distribución y asignaciones; volver a habilitar permiso simulado y presencia 25 para capturar 8 y 4 en Pesadas. Si ya existe una revisión, se recupera al abrir; no asumir una base vacía ni volver a asignar los mismos 25. El Modo Pesaje oculta el panel QA para conservar el HMI. Para terminar, detener el servidor con Ctrl+C y el clúster con:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D 'C:\Users\jama2\Downloads\Trabajo\Baltrek\Aveliza\Antigravity\f56a7-isolated-pg' stop -m fast
```

El CI reconstruye la fixture desde cero en PostgreSQL 17 y ejecuta el recorrido montado. No montar el puente localhost en el build conectado ni utilizar datos reales. P07/NET09 siguen sin habilitación efectiva; el dry-run administrativo informado por Data devolvió 403. PRODUCTIVE continúa cerrado.

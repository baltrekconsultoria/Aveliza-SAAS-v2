# AVELIZA — F2-MOVEMENTS-DEMO01: demo QA de trazabilidad T2

**Estado:** `READY FOR MANUAL QA` tras las validaciones técnicas indicadas en el handoff.
**Fecha objetivo QA:** 06/11/2026. **Demo cliente:** 09/11/2026.
**Alcance:** simulación local, efímera y sintética. No representa inventario, registros operativos, balanza física ni datos reales.

## Objetivo y alcance funcional

La pestaña **Trazabilidad QA** demuestra una cadena de pesadas T2: lote → ticket → pesada de recepción → ticket → pesada de transferencia. Cada pesada conserva su snapshot, pertenece a un solo lote y ticket, registra origen/destino y referencia explícitamente su predecesora con `id_pesada_origen`.

La demo usa el catálogo QA configurable para validar rutas. No usa el modelo de continuidad 01C FULL como motor de dominio, no persiste datos, no llama a Supabase y no calcula stock.

## Cómo abrir la demo

1. Inicie la aplicación con el flujo QA de Warehouse T2 habilitado por el entorno existente.
2. Abra **Almacén / Pesadas T2**.
3. Seleccione la sexta pestaña **Trazabilidad QA**.
4. Verifique el aviso permanente: `SIMULACIÓN QA - NO REPRESENTA INVENTARIO NI REGISTROS OPERATIVOS`.

La información permanece mientras se navega entre las pestañas de Warehouse T2 durante la sesión; se reinicia al refrescar o con **Reiniciar**.

## Datos de ejemplo

| Elemento | Datos QA |
| --- | --- |
| Lote | `LOT-QA-001`, Granja QA, Pollo QA, placa `QA-001` |
| Recepción | `PSD-001`, `TKT-R-001`, T1 → Temporal M1, 1000 kg, 50 jabas, 400 aves |
| Transferencia | `PSD-002`, `TKT-T-001`, Temporal M1 → Fijo M1, 975 kg, 50 jabas, 400 aves |
| Procedencia | `PSD-002.id_pesada_origen = PSD-001` |
| Merma | `-25.0 kg (-2.5%)` |

Pulse **Cargar ejemplo QA** para cargar exclusivamente estos datos sintéticos. Las capturas son distintas (`CAP-QA-001` y `CAP-QA-002`).

## Pasos de QA manual

1. Pulse **Reiniciar** y cree un lote QA en la sección **1. Lote**.
2. Selecciónelo en el desplegable de lote.
3. Registre una recepción con ticket, pesada, captura, T1 como origen y Temporal M1 como destino.
4. Cree una transferencia en otro ticket; seleccione explícitamente la pesada anterior, use Temporal M1 → Fijo M1 y cambie kg, jabas o aves si desea.
5. Confirme que el historial muestra dos snapshots distintos, el mismo lote y el enlace de procedencia.
6. Confirme que la merma muestra el signo y porcentaje con base en el peso inicial.
7. Cambie de pestaña y vuelva a **Trazabilidad QA**: los datos de la sesión deben seguir presentes.

## Resultado esperado y casos negativos

La segunda pesada se acepta sólo si el lote coincide, su origen coincide con el destino de la predecesora y la ruta activa existe en el catálogo QA. La variación de cantidades está permitida; no se exige igualdad FULL.

Pruebe mensajes comprensibles para: lote inexistente, ID de pesada duplicado, captura reutilizada, ruta no configurada/inactiva, predecesora inexistente, otro lote, origen no continuo, autorrelación, cantidades inválidas y doble confirmación. El modelo también evita ciclos y rechaza merma con peso inicial cero.

## Checklist QA para viernes

- [ ] La pestaña Trazabilidad QA es visible y mantiene el aviso de simulación.
- [ ] El botón de ejemplo produce `PSD-001` y `PSD-002` con merma `-25.0 kg (-2.5%)`.
- [ ] Flujo manual registra recepción y transferencia con tickets distintos.
- [ ] Se permiten cantidades de transferencia diferentes.
- [ ] El historial conserva ambos snapshots y procedencia inmediata.
- [ ] Los rechazos negativos se entienden y no añaden una pesada.
- [ ] Reiniciar elimina sólo los datos locales de la demo.
- [ ] Navegar entre pestañas no reinicia la demo.

## Limitaciones, evidencia pendiente y diferencia frente al alcance operativo

La demo no incluye anulación/reemplazo, autorización por roles, día cerrado, persistencia, concurrencia, hardware, inventario, ubicaciones de stock ni migraciones. Sus IDs, fechas, lotes, tickets, capturas y rutas son QA. La confirmación del cliente sigue pendiente; este documento no afirma aprobación funcional más allá de la demostración verificable.

Evidencia pendiente para el cierre QA: ejecución visual en el navegador objetivo y retest manual por QA. El alcance operativo final requerirá el contrato de permisos, catálogo autorizado, persistencia/auditoría, resolución histórica de correcciones y validación independiente antes de cualquier integración productiva.

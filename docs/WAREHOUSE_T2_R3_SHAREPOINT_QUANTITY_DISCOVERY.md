# Warehouse T2 — R3.1-B: mapping de cantidades comerciales SharePoint / Power Apps

**Estado:** cierre documental read-only basado en inspección manual de Power Apps Studio. Este documento no autoriza ni realiza cambios en adapter, mapper, contratos, QA, Power Apps, SharePoint, Graph, Supabase, SQL ni migraciones.

## 1. Alcance y fuente de evidencia

La inspección manual se realizó en la aplicación `APP_AVELIZA_COMERCIAL`, pantalla `Editar_detalle_pedido`, formulario `Form_RegistrarProducto_1`, cuyo `DataSource` es `TBR_CLIENTES_DETALLE`.

La evidencia confirmada en este cierre es la configuración de las seis DataCards: su `DataField`, el valor de origen mostrado por `Default` y el valor de destino preparado por `Update`. No se escribieron datos en SharePoint o Power Apps, no se modificó Supabase y no se inspeccionó ni ejecutó el guardado completo mediante `SubmitForm`.

Las seis cantidades son independientes: Cantidad, Hembra y Macho no deben calcularse entre sí; y las familias Preventa y Confirmado no deben intercambiarse ni usarse como fallback una de otra.

## 2. Semántica confirmada en el formulario

La siguiente matriz queda confirmada por inspección de tarjetas en `Form_RegistrarProducto_1`. Los nombres internos se conservan exactamente como fueron observados, incluidas mayúsculas, guiones bajos y la denominación histórica.

| Concepto funcional | `DataField` (internal name) | `Default` confirmado | `Update` confirmado | Estado |
| --- | --- | --- | --- | --- |
| Cantidad Confirmado | `cantidad` | `ThisItem.cantidad` | `Value(DataCardValue56_3.Text)` | CONFIRMADO EN FORMULARIO |
| Hembra Confirmado | `cantidadhembra` | `ThisItem.'cantidad hembra'` | `Value(DataCardValue64_3.Text)` | CONFIRMADO EN FORMULARIO |
| Macho Confirmado | `cantidadmacho` | `ThisItem.'cantidad macho'` | `Value(DataCardValue39_1.Text)` | CONFIRMADO EN FORMULARIO |
| Cantidad Preventa | `Cantidad_confirmada` | `ThisItem.Cantidad_preventa` | `Value(DataCardValue23.Text)` | CONFIRMADO EN FORMULARIO |
| Hembra Preventa | `Hembra_Confirmado` | `ThisItem.Hembra_preventa` | `Value(DataCardValue27.Text)` | CONFIRMADO EN FORMULARIO |
| Macho Preventa | `Macho_confirmado` | `ThisItem.Macho_preventa` | `Value(DataCardValue28.Text)` | CONFIRMADO EN FORMULARIO |

### Lectura semántica

- Las tarjetas identificadas como Confirmado persisten en `cantidad`, `cantidadhembra` y `cantidadmacho`.
- Las tarjetas identificadas como Preventa persisten en `Cantidad_confirmada`, `Hembra_Confirmado` y `Macho_confirmado`.
- El `Default` de cada tarjeta muestra el valor de lectura asociado a su etiqueta funcional. En la familia Preventa, dicho origen tiene nombres históricos `Cantidad_preventa`, `Hembra_preventa` y `Macho_preventa`, aunque el `DataField` de destino contiene `confirmada`/`Confirmado`.
- En la familia Confirmado, los `Default` de Hembra y Macho conservan los nombres con espacio `ThisItem.'cantidad hembra'` y `ThisItem.'cantidad macho'`; sus destinos internos observados son, respectivamente, `cantidadhembra` y `cantidadmacho`.

La denominación histórica de varios nombres internos no coincide con su significado funcional actual. En particular, `Cantidad_confirmada`, `Hembra_Confirmado` y `Macho_confirmado` son los `DataField` de las tarjetas Preventa confirmadas. El nombre interno no debe reinterpretarse, corregirse ni utilizarse para invertir el mapping.

## 3. Inventario técnico confirmado

| Lista | Función en Power Apps | Internal name exacto | Expresión `Update` |
| --- | --- | --- |
| `TBR_CLIENTES_DETALLE` | Cantidad Confirmado | `cantidad` | `Value(DataCardValue56_3.Text)` |
| `TBR_CLIENTES_DETALLE` | Hembra Confirmado | `cantidadhembra` | `Value(DataCardValue64_3.Text)` |
| `TBR_CLIENTES_DETALLE` | Macho Confirmado | `cantidadmacho` | `Value(DataCardValue39_1.Text)` |
| `TBR_CLIENTES_DETALLE` | Cantidad Preventa | `Cantidad_confirmada` | `Value(DataCardValue23.Text)` |
| `TBR_CLIENTES_DETALLE` | Hembra Preventa | `Hembra_Confirmado` | `Value(DataCardValue27.Text)` |
| `TBR_CLIENTES_DETALLE` | Macho Preventa | `Macho_confirmado` | `Value(DataCardValue28.Text)` |

La evidencia anterior confirma la semántica de las tarjetas dentro del formulario y el destino declarado por cada `DataField`. No declara el tipo SharePoint de las columnas ni expone valores de negocio.

## 4. Evidencia pendiente: guardado y transición de estado

Este cierre no verifica el recorrido completo de persistencia. Sigue pendiente inspeccionar y documentar, sin inferencias:

1. El control de guardado y su `OnSelect`, incluido el `SubmitForm(Form_RegistrarProducto_1)` si existe.
2. Las propiedades `OnSuccess` y `OnFailure` de `Form_RegistrarProducto_1`, y cualquier `Patch`, variable, colección o lógica posterior asociada.
3. La relación exacta entre el registro de `Item`, la operación de guardado y la columna finalmente persistida en SharePoint.
4. El botón Confirmar y cualquier `Patch` que cambie `TBR_CLIENTES.Estado_venta`, incluido si toca o no cantidades de detalle.

Por lo tanto, no se afirma que el guardado completo haya sido verificado mediante `SubmitForm`, ni que el `OnSuccess` confirme una escritura en SharePoint. Tampoco se afirma que la aplicación actual bloquee automáticamente modificaciones de pedidos confirmados; esa conducta requiere evidencia explícita de fórmulas y flujo ejecutado.

## 5. Mapping técnico futuro del adapter Graph

Cuando un incremento separado tenga autorización para modificar código, el adapter Graph deberá asignar los seis internal names ya confirmados a seis propiedades raw independientes:

| Propiedad raw futura | Campo Graph / SharePoint exacto |
| --- | --- |
| `quantity` | `cantidad` |
| `femaleQuantity` | `cantidadhembra` |
| `maleQuantity` | `cantidadmacho` |
| `presaleQuantity` | `Cantidad_confirmada` |
| `presaleFemaleQuantity` | `Hembra_Confirmado` |
| `presaleMaleQuantity` | `Macho_confirmado` |

El adapter será el único lugar de la asignación SharePoint → raw. El mapper debe preservar literalmente los seis valores y no renombrar, intercambiar, derivar ni reconstruir cantidades. El helper de lectura numérica, si se usa, solo puede validar transporte; no resuelve semántica, no debe coercer strings numéricos y no debe aplicar fallback entre las seis columnas.

No se modifica adapter, mapper ni QA en esta tarea.

## 6. Pruebas necesarias antes de implementar el mapping

El incremento de implementación deberá añadir pruebas que usen seis valores sintéticos distintos y demuestren, simultáneamente, que:

1. `cantidad`, `cantidadhembra` y `cantidadmacho` alimentan exclusivamente Cantidad, Hembra y Macho Confirmado.
2. `Cantidad_confirmada`, `Hembra_Confirmado` y `Macho_confirmado` alimentan exclusivamente Cantidad, Hembra y Macho Preventa, pese a sus nombres históricos.
3. Una fixture espejo con los valores intercambiados falla si Preventa y Confirmado se invierten.
4. Cantidad, Hembra y Macho permanecen independientes: no se suma Hembra + Macho para producir Cantidad, ni se derivan desgloses desde Cantidad.
5. `null`, campo ausente, número finito, string numérico y tipo inválido se tratan según el contrato de transporte aprobado, sin coerción ni fallback entre columnas.
6. El mapper realiza passthrough de seis valores distintos, sin cambios por `Estado_venta` mientras no exista un contrato separado de elegibilidad.

Las pruebas de integración posteriores también deberán recorrer explícitamente `SubmitForm` y `OnSuccess` en un entorno autorizado antes de declarar persistencia end-to-end.

## 7. Restricciones mantenidas

- No escribir en SharePoint ni Power Apps.
- No modificar Supabase.
- No modificar adapter, mapper, contratos ni QA.
- No efectuar commit, push ni deploy.
- No exponer pedidos, clientes, cantidades reales, secretos ni URLs con tokens.
- No usar la aparente semántica del nombre interno como sustituto de la evidencia de tarjeta confirmada.

## Veredicto

**F2-R3.1-B READY FOR CHECKPOINT REVIEW**

El mapping semántico de las seis tarjetas queda documentado y preserva su independencia. La verificación del mecanismo de guardado, `OnSuccess` y la persistencia end-to-end queda explícitamente pendiente para un seguimiento autorizado.

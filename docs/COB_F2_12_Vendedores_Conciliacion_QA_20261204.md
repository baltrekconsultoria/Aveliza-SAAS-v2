# AVELIZA — COB-F2.12 | Alta y conciliación de vendedores (2026-12-04)

**Corte:** preparación técnica Power Apps; **NO implementado ni publicado**. Este checkpoint continúa [COB-F2.11](COB_F2_11_Checkpoint_Consolidado_20261203.md) sin modificar su contrato Power BI de 22 columnas.

## Decisión funcional

Roberto solicitó cinco códigos Bazsoft para los vendedores de alta reciente, entregados por TI el 04/12. Los cinco códigos aportados son cadenas de **tres dígitos**, mientras que las equivalencias previas utilizan mayoritariamente códigos ERP de seis caracteres. **No prefijar, convertir ni aprobar automáticamente** hasta verificar correspondencia y formato contra el maestro ERP. Hay un sexto registro sin equivalencia identificado como prueba; no incluirlo en regularización operativa. Se conservarán las equivalencias ya aprobadas. No se almacenan nombres individuales ni códigos recibidos en este repositorio.

El criterio de conciliación para Cobrador ERP sigue requiriendo equivalencia aprobada. El nuevo alta en Power Apps generará solicitud PENDIENTE, no aprobación tácita por parecido de nombres. Se permitirá que Power BI presente el nombre original Vendedor_APP como dato informativo separado del estado y código ERP (incremento posterior).

## Evidencia en SharePoint (lectura)

Se consultaron 41 registros de TBM_VENDEDOR y 35 de TBM_COB_EQUIVALENCIAS_COBRADORES: 35 códigos Aveliza presentes y seis ausentes (cinco vendedores y un registro de prueba). Hay cuatro equivalencias preexistentes PENDIENTE, independientes de los cinco nuevos. La conciliación se realizó por código Aveliza, no por nombre, y el registro de cobranza que motivó el incidente mantiene correctamente su vendedor de origen. **No se escribieron ni crearon filas** en SharePoint.

## Auditoría de APP_AVELIZA_COMERCIAL(10).msapp

- Pantallas exactas: `GestiónVendedor`, `Crear_Editar_Vendedor`; formulario `Form_vendedor`.
- DataSource del formulario: `TBM_VENDEDOR`, campos `Title`, `ZONA`, `C_x00d3_DIGOVENDEDOR`.
- `Icon10_3.OnSelect` ejecuta SubmitForm seguido de Navigate y Notify antes de que se confirme el éxito. Corregir: dejar solo SubmitForm; OnSuccess registra/actualiza solicitud y decide navegación; OnFailure notifica error.
- `TBM_COB_EQUIVALENCIAS_COBRADORES` **no está conectado** en `References/DataSources.json`. Agregarlo por Studio y verificar nombres de campos visibles (internos SharePoint: Title, field_1 a field_7).
- `LabelVendedor` construye código Aveliza con último ID+1; riesgo separado de colisión concurrente, no equivalente a código Bazsoft.
- No modificar los dos formularios de cobranza ni eliminar códigos existentes.

## Diseño propuesto COB-F2.12A/B

1. Regularizar cinco filas con identidad existente, código Aveliza, nombre y código textual aportado; estado PENDIENTE hasta validación ERP, sin duplicar ni alterar APROBADO.
2. En `Crear_Editar_Vendedor`, permitir capturar código Bazsoft (texto opcional) y ver estado de conciliación. Si no existe código, alta de vendedor continúa y genera PENDIENTE.
3. En `Form_vendedor.OnSuccess`, utilizar `LastSubmit` y la clave Aveliza para crear una sola solicitud o actualizar una PENDIENTE. Nunca sobreescribir APROBADO. Notificar por separado errores de la segunda escritura y no navegar si falló.
4. En `GestiónVendedor`, mostrar estado; controlar permisos del rol que edita y aprueba. No dar a vendedores autorización para autoaprobar.
5. Exigir idempotencia del lado servidor/clave única en field_1; un LookUp seguido de Patch no es garantía de unicidad bajo concurrencia.
6. Pruebas: crear con y sin código, editar pendiente/aprobado, doble guardado concurrente, error de permisos, conservación de ceros iniciales, visual de gestión y regresión de cobranza.
7. La fuente única del código Bazsoft es la lista de equivalencias; no mantener códigos redundantes en TBM_VENDEDOR sin rediseño explícito.

**Artefacto QA preparado en chat:** `COB_F2_12_PowerApps_QA_Guia.zip` con la secuencia y fórmulas propuestas; contiene identificadores técnicos pero no datos privados de cobranzas. No se incorpora ZIP binario a GitHub. El .msapp no se alteró: cambiar YAML interno de forma aislada podría desincronizar Controls y metadatos; la integración/compilación necesita Power Apps Studio.

## Barreras y continuidad

- Estado real: `QA_PREPARADO`, no conectado a la tabla de conciliación en Power Apps, sin formularios editados, sin prueba en Studio ni publicación.
- Antes de permitir uso: confirmar códigos Bazsoft exactos contra maestro ERP, permisos sobre la lista, nombres Power Fx, clave única, manejo de segundo Patch y fallback operativo.
- Próximo: completar COB-F2.12A (regularización pendiente/aprobación), implementar COB-F2.12B en copia de Studio, ejecutar pruebas, luego COB-F2.12C en Power BI (Vendedor_APP visible, Cobrador ERP con aprobación, estado separado), y COB-F2.12D certificación/republicación.
- Ningún cambio en Make, Power BI o las pantallas de registro de cobranzas por este checkpoint. No registrar secretos, datos individuales, ni credenciales.

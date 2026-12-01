# COB-F2.06C.2A — aprobación y contrato de equivalencias

Fecha 01/12/2026. TI confirma que los vendedores propuestos son las mismas personas. Se interpreta como aprobación de 29 coincidencias únicas y dos casos de nombres reordenados (31/35, 88,57%). El homónimo ERP tiene dos códigos: la confirmación de identidad no resuelve por sí sola cuál está vigente; se conserva pendiente hasta confirmar código exacto. Tres casos especiales continúan pendientes. No se excluye ninguna cobranza.

## Persistencia propuesta
Lista privada TBM_COB_EQUIVALENCIAS_COBRADORES, independiente de TBM_VENDEDOR. Plantilla privada XLSX generada con 35 filas, 31 APROBADO y 4 PENDIENTE; sin códigos aprobados en pendientes. Verificación contra maestro ERP original: 31 códigos únicos y documento/serie completos; validación contra maestro cloud vigente aún pendiente. No se sube la plantilla real ni datos personales a GitHub.

Campos texto: VendedorSP_ID (único), Codigo_Vendedor_SP (único), VendedorSP, CodCobrador_Aprobado, Estado_Equivalencia, Fecha_Aprobacion (ISO), Referencia_Aprobacion, Observacion. Documento, serie y nombre ERP se obtendrán del maestro cloud por código exacto, no se duplicarán en lista (conservar espacios de serie y ceros iniciales). Restringir edición a TI/contabilidad y lectura a identidad autorizada de refresh. Versionar cambios. Verificar nombres reales de columnas tras importación, no asumir nombres internos.

## Gate de activación
Validar unicidad de claves, correspondencia vigente SP, código ERP único y documento/serie no vacíos, estado APROBADO y referencia de aprobación. Históricos solo por nombre normalizado único sin conflicto; no inventar códigos ni multiplicar filas. Campos C/D/W/X vacíos en casos no acreditados. Certificar conteos e importes antes/después, sin modificar OCR, Power Apps ni datos comerciales. Lista aún no creada ni integrada; actualización cloud recurrente pendiente de estabilización. No autoriza importación ERP.

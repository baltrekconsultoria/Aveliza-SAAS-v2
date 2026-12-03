# COB-F2.10.8 — Observación APP y control provisional

Fecha: 2026-12-03 (Lima).

Se preparó el PBIP corregido a partir de la versión adjunta: Observacion_APP al final de CARGA MASIVA (29 columnas: 26 ERP + 3 auxiliares); filtro de página Control_Registro = OPERATIVO, visible y bloqueado en modo lectura; texto de exportación actualizado. Solo tres JSON PBIR modificados; modelo, DAX, Power Query, caché y demás páginas preservados. Validación estática conforme; ejecución Desktop, exportación y publicación pendientes. El filtro es provisional, no sustituye controles ERP; los registros retenidos permanecen en origen y se revisan antes de liberar.

## Backlog aprobado: COB-F2.10.8C — EsPrueba
Diferido por decisión funcional. No implementar ahora. Propuesta futura: campo Sí/No EsPrueba en TB_COBRANZA; definir responsables y permisos de clasificación, revisar formularios vendedor y administrador, tratamiento histórico y auditoría, adaptar control Power BI. No asumir que comentarios ambiguos acreditan pruebas. No crear columnas ni modificar Power Apps sin aprobación.

## Pendientes
Certificar Power BI en Desktop/Service y reconciliar registros OCR; mapear MotivosRevision y VersionParser en Make (28, 30, 41); diseñar recuperación histórica sin duplicidades. No incluir datos de cobranzas, imágenes, cachés, credenciales ni exportaciones productivas en GitHub.

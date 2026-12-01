# COB-F2.06C.2A.4 — resultados de ejecución Desktop

Corte 01/12/2026. Evidencia: capturas y salidas DAX aportadas por TI. El error inicial de navegación por Id de lista fue superado tras comprobar el catálogo de SharePoint y cambiar la selección a comparación normalizada de GUID, exigiendo una sola fila. La causa exacta del fallo inicial no está acreditada.

- Vista previa final de TB_CONCILIACION_COBRADORES: 17 columnas, 35 filas.
- DAX Estado_Aprobacion: 31 APROBADO_VERIFICADO, 4 PENDIENTE.
- DAX TB_CARGA_MASIVA Estado_Cobrador: 61013 APROBADO_VERIFICADO, 2301 PENDIENTE, 223 SIN_COINCIDENCIA; total 63537. Cobertura por estado 96,03%; 2524 pendientes/sin coincidencia (3,97%). Son 12 filas más que en el corte anterior de 63525; no comparar como pérdida/duplicación sin verificar el mismo refresh.
- Gate de integridad pendiente: igualdad de filas APP/carga/IDs únicos, EXCEPT bidireccional ID+importe = 0/0, comprobar C/D/W/X completos en aprobados y vacíos en no aprobados. No se certifica importación ERP ni rendimiento/refresh Service.
- Siguiente: COB-F2.06C.2B, priorizar excepciones de clientes por frecuencia de cobranzas y conservar identidad estable; no aprobar solo por nombre sin revisión. Los cuatro vendedores pendientes continúan sin código autorizado. No se modificaron listas, Make, Power Apps ni reporte publicado desde este checkpoint. Sin datos personales ni transacciones en GitHub.

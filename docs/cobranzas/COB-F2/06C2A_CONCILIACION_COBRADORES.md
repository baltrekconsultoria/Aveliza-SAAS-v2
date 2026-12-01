# COB-F2.06C.2A — revisión de cobradores

Corte 01/12/2026. Estado: matriz de aprobación preparada; ninguna equivalencia nueva aprobada.

- Resultado DAX reportado por TI: 35 vendedores, 29 candidatos por nombre único, 1 homónimo ERP, 2 maestros incompletos, 3 sin coincidencia exacta.
- Revisión del Excel ERP original: dos casos sin coincidencia contienen las mismas palabras del nombre en distinto orden; el homónimo tiene dos códigos, uno con documento y serie completos. Se prepararon tres propuestas adicionales sin aprobar. Cobertura potencial 32/35 (91,43%), no cobertura efectiva de transacciones.
- Dos maestros carecen de documento/serie; un vendedor no tiene candidato acreditado. No fabricar datos ni excluir cobranzas.
- Matriz privada XLSX de 35 filas preparada para aprobación por identidad comercial estable (ID SharePoint y código), código ERP exacto, responsable, fecha y evidencia. Códigos y series como texto; espacios finales originales preservados. No almacenar nombres ni matriz real en GitHub.
- PBIP adjunto: ZIP íntegro; conserva cache de datos, TB_CARGA_MASIVA y TB_CONCILIACION_COBRADORES como particiones M. Conteos recuperados reportados: 63525 cobranzas y carga, 35 cobradores, 2110 clientes. No se modificó el PBIP ni SharePoint.
- Gate: recibir aprobación funcional explícita, verificar contra maestro cloud vigente, definir almacenamiento privado y controlar unicidad, consistencia de documento/serie, identidad histórica por nombre único. Solo entonces integrar C/D/W/X y validar igualdad de filas e importes. El fallo recurrente de actualización sigue pendiente en F2.07A; no confundir recuperación de cache con refresh certificado.

# AVELIZA | COB-F2 — checkpoint de integración contable

**Corte:** 01/12/2026. **Estado:** COB-F2.06C en curso; QA funcional, no certificado para importación ERP.

## Alcance y decisiones

Frente comercial Power Apps / SharePoint / Make OCR / Power BI, independiente del SAAS logístico NET-09 y PERSIST-07. Esta rama documental no altera sus planificaciones.
- Empresa manual entre las cuatro sedes; cuenta dependiente de empresa, vacía para En Cartera; códigos y descripciones completos como texto. Conservar ceros iniciales, empresa de 54 caracteres y serie contable tal como exige el maestro.
- Mantener los catálogos originales y las seis nuevas columnas opcionales de TB_COBRANZA; tres catálogos contables separados (4 empresas, 13 cuentas, 7 tipos). 12 cuentas activas, una pendiente de confirmación; no habilitar por aproximación.
- Vendedor = cobrador. No equiparar códigos comerciales con ERP por similitud. Cruces por nombre son candidatos, no aprobaciones; las cobranzas históricas carecen de ID estable de cliente/vendedor.
- Descargar todos los registros del período, incluso sin OCR, sin excluir por estado. Z conserva el estado OCR original; las alertas contables son independientes.
- Fuente de maestros en SharePoint Online, biblioteca Maestros_ERP, archivo Maestro_ERP_Cobranzas.xlsx. No usar rutas locales. Restringir accesos, certificar identidad de refresh y evitar publicación pública.
- Report Builder diferido por decisión del usuario; conservar visual de 27 columnas (26 ERP + ID_Pago al final). Retirar AA solo de una copia de la descarga, sin deduplicar. La exportación de QA no autoriza importación.

## Evidencia y estado
| Incremento | Resultado | Gate pendiente |
|---|---|---|
| F2.00–02 | Decisiones y catálogos instalados; 6 columnas nuevas | Permisos, índices y cuenta pendiente |
| F2.03 | Dos formularios, seis mapeos cada uno; 8 pruebas funcionales confirmadas por TI | Persistencia real y prueba extremo a extremo |
| F2.04 | Parser V3.2.2 compatible estáticamente; no se requiere cambiar Make para fase contable | Prueba real de webhook/OCR, seguridad y duplicados |
| F2.05A.1 | ELICET 23 campos, tabla intermedia y 19 medidas; día completo conforme Desktop | Rendimiento Service representativo |
| F2.05A.2 | 2110 clientes: 1625 documento/nombre, 372 solo nombre, 90 sin coincidencia, 10 documento duplicado, 10 nombre distinto, 3 homónimos | Validación de excepciones e identidad histórica |
| F2.05A.3 | 35 vendedores: 29 candidatos únicos, 3 sin coincidencia, 2 maestro incompleto, 1 homónimo | Aprobar equivalencias y documento/serie |
| F2.05A.4 | Maestro cloud leído y carga Desktop reportada | Refresh Service y permisos |
| F2.05B | 63525 filas APP y carga, 63525 IDs únicos; EXCEPT bidireccional 0/0; sin dos extremos de origen, S/ 84899921.23 en ambos y diferencia 0 | Revisar extremos con funcional; conservarlos hasta aprobación |
| F2.06A | 7 páginas, visual CARGA MASIVA con 26 medidas y ID; captura Service QA con 549 filas, S/ 908435.51 | Rendimiento multi-periodo, refresh programado |
| F2.06B | CSV real: 549 filas, 549 IDs únicos, 27 columnas; proyección local conserva 549 filas/26 columnas; 503 combinaciones contables distintas (46 adicionales coincidentes) | Validar XLSX real y formato de importación |
| F2.06B.1–2 | RDL generado y abierto, conexión configurada; autenticación 401 impidió ejecución; diferido | No bloquea entrega con retirada manual de AA |
| F2.06C | Auditoría de reglas, 7 consultas DAX de QA preparadas | Validación de reglas y aprobaciones |
| F2.07–08 | Pendientes | Certificación integral y entrega |

La última base PBIP recibida conserva TB_CARGA_MASIVA como consulta M, no la variante QA4 DAX; no sustituir una arquitectura ya validada. La muestra CSV (30/11–01/12) tiene 430 códigos cliente propuestos, seis campos nuevos de Power Apps sin datos y cobradores sin asignar. 305 Procesado, 234 Revisión manual y 10 Revisión manual sin elementos de Power Automate. No confundir completitud con validez.

## Contrato de 26 columnas (estado QA)
| Col | Campo | Regla / gate |
|---|---|---|
| A | CodEmpre | Snapshot APP |
| B | EMPRESA | Snapshot APP, verificar 54 caracteres |
| C | doc_codigo | Maestro cobradores aprobado |
| D | rec_serie | Maestro cobradores aprobado, conservar espacios requeridos |
| E | rec_numero | AUTO, propuesta basada en 9 ejemplos |
| F | Fec Registro | Creación APP, propuesta |
| G | Fec Contab | Pendiente: fecha depósito, fecha recibo o criterio contable |
| H | CodCli | Propuesta doble coincidencia y nombre único |
| I | Nombre Cliente | Maestro ERP correspondiente |
| J | tab_codigo | Pendiente regla ForPagos |
| K | ForPago | Descripción exacta ForPagos |
| L | Num Recibo | Serie-número OCR si RECIBO_INGRESO único |
| M | Fecha de recibo | OCR recibo único |
| N | CodCajaBanco | Snapshot APP, vacío En Cartera |
| O | Cta_CtaDes | Snapshot APP, vacío En Cartera |
| P | CodDeposito | Snapshot APP |
| Q | ForDeposito | Snapshot APP |
| R | Nro_Operac Origen | Pendiente validar código OCR y caso recibo |
| S | Nro_Operac Destino | Pendiente confirmar cuándo igual a R |
| T | Fech Deposito | Fecha OCR operación no recibo; caso cartera pendiente |
| U | Moneda | PEN candidato; no asumir para todos |
| V | Importe | Monto APP, una fila por cobranza provisional; no duplicar por adjuntos |
| W | CodCobrador | Maestro aprobado |
| X | Cobrador | Maestro aprobado |
| Y | Observacion | Pendiente: hora operación o texto de observación |
| Z | Estado | Estado OCR original, no inventar para múltiples/sin OCR |

## F2.06C — hallazgos y plan
Excel ERP original: 7 hojas (Recibos, Empresas, Clientes, Bancos, TipoDepositos, ForPagos, Cobradores). 9 ejemplos, 3673 clientes, 101 cobradores, 5 formas de pago. En ejemplos: CDP para Agente/Yape/Transferencia/PLIN (7); EFE para En Cartera (2); PEN y AUTO en 9; Fec Contab=Fech Deposito en 9; R=S en 8 informados y ambos vacíos en uno. Hora en Observacion en 6. No hay ejemplos Cajero/Ventanilla ni CHQ/EFC/EFO. No generalizar sin aprobación funcional.
1. Ejecutar QA de cobertura, candidatos cobradores, excepciones clientes, prioridad por cobranzas, catálogos, simulación de reglas e integridad. No modifica modelo semántico, conexiones, relaciones ni visuales. Referencias verificadas estáticamente; motor DAX pendiente.
2. Aprobaciones privadas por ID comercial estable + código ERP exacto, responsable, fecha, evidencia y decisión. Validar código único/existente y consistencia con maestro en cada refresh; no aprobar homónimos por nombre. Priorizar excepciones con cobranzas en período.
3. Probar una cobranza real registrada con la nueva app: seis campos persistidos, coherencia empresa/cuenta/tipo, excepción cartera, OCR y carga masiva. No crear datos ficticios productivos.
4. Confirmar G/J/K/R/S/T/U/Y, E/F, tratamiento recibos, series, importe y múltiples adjuntos, libro de 7 hojas vs hoja Recibos, y cuenta pendiente. Mantener campos desconocidos vacíos y Estado_Carga=NO_CERTIFICADO_ERP.
5. Incorporar únicamente reglas/equivalencias aprobadas, verificar igualdad por ID y monto, no cambiar los valores extremos hasta validación funcional, probar 26 columnas exactas después de retirar AA en copia y validar importación controlada.
6. Certificar Service (autenticación, permisos, refresh, rendimiento, exportación), publicar solo con aprobación.

## Seguridad / límites
No subir PBIP con cache, Excel maestros, datos personales, CSV reales, código fuente de Power Apps ni blueprint Make con credenciales. Rotación de credencial expuesta y control de duplicados OCR siguen pendientes; sin cambios a Make ni otros sistemas. Esta documentación registra resultados reportados por TI y verificaciones estáticas, no una certificación del motor de Power BI ni una autorización para importar.

Fuentes: acta de decisiones y contrato SharePoint del 30/11; Excel ERP original; último PBIP y CSV QA del 01/12; pruebas DAX y capturas reportadas por TI; conversación con Elizabeth del 30/11. 

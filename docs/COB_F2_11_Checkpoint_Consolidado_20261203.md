# AVELIZA — Cobranzas | Checkpoint consolidado COB-F2.11

**Corte:** 2026-12-03 (America/Lima).  
**Estado:** COB-F2.11 publicado en Power BI Service, confirmado por TI. Certificación Desktop y prueba de longitud en Excel conformes. Validación final del nuevo archivo en Bazsoft pendiente. Este documento es el punto de continuidad del frente de cobranzas; no modifica la planificación SaaS, NET-09 ni PERSIST-07.

## 1. Alcance y trazabilidad

Se consolida la continuidad de COB-F2.06C a COB-F2.11 a partir de los checkpoints previos, auditorías de desarrollo, resultados DAX entregados por TI y confirmaciones funcionales. Los resultados de muestras no equivalen a una auditoría integral de producción. No se adjuntan datos de clientes, IDs de cobranzas individuales, imágenes, montos individuales, cachés, archivos productivos ni secretos. El código y los artefactos entregados en el chat no se incorporan en este commit documental.

Referencia anterior: [COB-F2.10.8 — Observación y backlog](COB_F2_10_8_Observacion_Backlog.md), commit e8e1330dc60ef53ccafc73c51d4cb589e69f90e4. El corte previo de catálogos y formularios está registrado hasta el commit 87c42e309dd9a5abf4eb98dc02a63b03b4c71556.

## 2. Arquitectura y decisiones vigentes

- Power Apps: dos formularios de cobranza, vendedor y administrador, ambos sobre TB_COBRANZA. Se incorporaron seis campos de catálogos: Codigo_Empresa, Empresa_Cobranza, Codigo_CajaBanco, Cuenta_Deposito, Codigo_TipoDeposito y Tipo_Deposito_Completo. Observación ya existe en ambos formularios y se guarda en Observaci_x00f3_n. No requiere nuevo campo ni republicación de Power Apps para los tickets finales.
- SharePoint: TB_COBRANZA es la fuente del registro APP; TB_COBRANZA_OCR contiene las extracciones. Mantener los valores originales, las equivalencias aprobadas y la evidencia fotográfica. Make escribe resultados OCR; no sustituye los datos comerciales originales.
- Make: escenario productivo de extracción de tickets 3691149; módulos 26 y 38 son limpiador principal y reintento. Router 29 exige EsValidoAutomatico y los campos requeridos; 28 registra Procesado, 30 Revisión manual, 41 es ruta alternativa ante errores de escritura previstos. No se relajaron los controles del router por los tickets de Power BI.
- Power BI: informe de cobranzas en Service, modelo APP REGISTRO COBRANZAS (1). TB_CARGA_MASIVA conserva una fila por ID_Pago y las columnas internas de conciliación/auditoría. La visual CARGA MASIVA utiliza medidas por ID. No se elimina del modelo un campo solo por retirarlo del exportador. Actualización manual del modelo; no se habilitó programación de refrescos.
- ERP Bazsoft: el cliente confirmó el funcionamiento de la carga masiva anterior al último ticket. La nueva estructura de 22 columnas fue publicada por TI el 03/12; no se ha acreditado aún una importación Bazsoft de esa versión exacta.

## 3. COB-F2.06C a COB-F2.08 — Integración y QA contable

| Tema | Decisión / evidencia |
| --- | --- |
| Catálogos | Empresas, cuentas y tipos de depósito con códigos de texto; no inferir empresa ni cuenta faltante. Catálogo de cuentas con una entrada pendiente; no aprobarla automáticamente. |
| Clientes | Equivalencias verificadas y propuestas por documento/nombre separadas de casos ambiguos. No asignar códigos ERP a coincidencias no autorizadas. Lote de revisión: 29 aprobaciones, 1 pendiente. |
| Cobradores | Lote de revisión: 31 equivalencias aprobadas, 4 pendientes. Mantener trazabilidad y excepciones. |
| Modalidad | CDP para depósitos bancarios, EFE para En Cartera; moneda PEN. En Cartera sin cuenta/operación/fecha de depósito bancaria. |
| Confiabilidad OCR contable | Un OCR, estado PROCESADO, importe COINCIDE, documento identificado distinto de recibo de ingreso y modalidad bancaria. Solo entonces se habilitan datos bancarios de exportación. No inventar fecha, monto ni número de operación. |
| Fecha y hora | Fecha contable y fecha de depósito coherentes cuando proceda; Observacion ERP conserva la hora HH:mm. Código OCR original conserva ceros iniciales y apóstrofe; normalización numérica solo en las dos columnas de operación ERP. |
| Integridad | Consolidación sin multiplicar importes por adjuntos. Diferencias de cortes de refresco observadas históricamente; la coincidencia de IDs en una misma tabla no prueba sincronización atómica entre consultas. |
| Publicación | Se habilitó exportación y publicación de la versión QA; reporte paginado y endurecimiento adicional del refresco quedaron fuera del incremento. |

## 4. COB-F2.10 — Correcciones y diagnóstico OCR

### 4.1 Power BI (publicado)

- 10.1: recuperar Nombre Cliente desde APP cuando no existe conciliación válida, manteniendo CodCli vacío. Preservar nombre ERP cuando corresponde.
- 10.2: Nro_Operac Origen y Destino como enteros sin apóstrofe, ceros iniciales ni separador de miles. Conservar Codigo_Operacion_OCR como evidencia. Códigos no numéricos o fuera de precisión segura de Excel no se convierten a la fuerza.
- 10.3: Url_imagen al final del visual; enlace directo si existe un OCR inequívoco; ficha de adjuntos cuando corresponde; vacío si no hay evidencia. Sin duplicar filas ni publicar enlaces públicos.
- Evidencia DAX del incremento: 63.787 filas y 63.787 IDs únicos; cero IDs vacíos, nombres omitidos, códigos no autorizados, operaciones distintas, operaciones en Cartera y enlaces directos incorrectos para OCR múltiple. Cobertura de enlaces: 60.797 directos, 1.522 fichas, 1.468 sin enlace. Comparación APP/carga con 262 IDs adicionales en carga; hipótesis de cortes distintos, no conciliación definitiva.

### 4.2 Diagnóstico del lote del cliente (10.4A)

Lote de 105 cobranzas: 61 procesadas, 43 revisión manual OCR (31 amarillas, 7 rojas, 5 negras) y 1 incidencia adicional de Power Automate. La cuenta inicial de 62 sin revisión OCR no equivale a 62 procesadas. En 26 de 31 amarillas el BI anterior contenía código, fecha, hora e importe coincidente; esto acredita disponibilidad, no exactitud visual ni aprobación automática. Clasificación DESCONOCIDO y otros controles bloqueaban la exportación, sin ser necesariamente errores del motor OCR. Los cinco restantes incluyen discrepancias de importe, monto no extraído y fechas incompletas. Los rojos incluyen agentes y cajeros; los negros corresponden a calidad de imagen según cliente.

### 4.3 Parser V3.3.2 (piloto productivo)

Evolución: V3.2.2 → V3.3.0 (Interbank y PLIN) → V3.3.1 (transferencia digital genérica) → V3.3.2 (PLIN con Plineo exitoso, Agente/Cajero BCP, Yape). Interbank se reconoce como INTERBANK_TRANSFERENCIA; APP_TRANSFERENCIA no inventa banco emisor; PLIN distingue plataforma y banco. Agente reconoce NO.OPE y monto recibido; Cajero contrasta monto principal, total, denominaciones e importe APP; Yape admite variante OCR del símbolo monetario con evidencia de estructura. Agente y Cajero conservan tipo BCP. PLIN sin año queda en revisión: no inferir año sin decisión funcional.

Pruebas locales reportadas durante el desarrollo: 402/402 regresiones frente a V3.3.1 y 34/34 pruebas específicas de bloqueo; 8 históricos reproducidos, 7 recuperables, 1 correctamente bloqueado. El paquete QA aislado contenía 17 pruebas por módulo, 34/34 locales, sin conexiones ni escrituras; no consta ejecución efectiva del escenario aislado en Make. Por decisión de TI se optó por piloto productivo directo. V3.3.2 instalado según reporte de TI; no se ha verificado independientemente el código efectivo de ambos módulos.

El piloto del 03/12: cinco registros OCR consultados, cuatro Procesado y uno Revisión manual, cinco importes coincidentes. Dos pruebas expresamente identificadas por el cliente recuperaron la transferencia digital y PLIN antes no reconocidos; posteriormente sus filas OCR devolvieron 404, aunque las cobranzas APP y observaciones de prueba persistían. Causa no acreditada; no afirmar eliminación ni cierre de conciliación. Dos Yape procesados y un PLIN sin fecha permanecían recuperables en SharePoint. Éxito de ejecución Make no equivale a éxito contable. No se ha certificado el flujo real de reintentos ni la ausencia global de duplicidades OCR. No extrapolar 7/8 al lote de 43.

### 4.4 Observación y control de prueba (10.8A/B/C)

Observacion_APP añadida al visual, independiente de Observacion ERP (hora). Control_Registro clasifica OPERATIVO, PRUEBA_CONFIRMADA, PENDIENTE_CONFIRMAR, REVISAR_EXCLUSION; filtro de página OPERATIVO, bloqueado en lectura. Los registros retenidos no se borran; revisión antes de liberar. Otras páginas conservan su información. COB-F2.10.8 publicado según TI; su exportación de 29 columnas queda sustituida por COB-F2.11. EsPrueba (Sí/No en TB_COBRANZA) diferido expresamente a backlog, con permisos, ambos formularios y tratamiento histórico por definir.

## 5. COB-F2.11 — Último ticket del cliente

Los cuatro puntos se atendieron solo en Power BI. Sin cambios a Power Apps, Make ni SharePoint para este ticket.

| Incremento | Implementación | Estado |
| --- | --- | --- |
| 11.1 Hora 24h | Normalización HH:mm existente; ocho pruebas locales reportadas. Excel cliente: 97/97 y 73/73 horas informadas válidas en sus dos hojas. | Conforme |
| 11.2 Empresa 54 | SharePoint ya almacenaba longitud 54 en tres registros de empresa 000 consultados. CM_02 reconstruye espacios ASCII finales con REPT en tiempo de consulta, sin rellenar vacíos ni truncar valores mayores a 54. | Conforme para empresas observadas 000 y 003 |
| 11.3 Monto APP / Monto IA | CM_Monto_APP refleja Importe; CM_Monto_IA refleja Monto_OCR solo con N_OCR=1, incluso si discrepa. Vacío sin OCR único. | Conforme |
| 11.4 Columnas Bazsoft | Retiro del visual de CodEmpre, doc_codigo, rec_serie, rec_numero, CodCli, tab_codigo, CodCajaBanco, CodDeposito y CodCobrador; preservación en modelo. | Implementado |
| 11.5 PBIP | Entrega de proyecto corregido; revisión estática reportada de tres archivos modificados, caché y demás páginas preservadas. | Completado |
| 11.6 QA Desktop / Excel | Controles DAX y LARGO en descarga ejecutados por TI. | Conforme para muestra |
| 11.7 Service | TI confirmó publicación 03/12/2026. | Publicado; validación de archivo Service e importación final Bazsoft pendientes |
| 11.8 Documentación | Este checkpoint y actualización de referencia anterior. | Registrado |

### 5.1 Contrato del visual / exportación

22 columnas en orden: 17 campos contables restantes y cinco auxiliares de revisión.

| N.º | Campo |
| ---: | --- |
| 1 | EMPRESA |
| 2 | Fec Registro |
| 3 | Fec Contab |
| 4 | Nombre Cliente |
| 5 | ForPago |
| 6 | Num Recibo |
| 7 | Fecha de recibo |
| 8 | Cta_CtaDes |
| 9 | ForDeposito |
| 10 | Nro_Operac Origen |
| 11 | Nro_Operac Destino |
| 12 | Fech Deposito |
| 13 | Moneda |
| 14 | Importe |
| 15 | Cobrador |
| 16 | Observacion |
| 17 | Estado |
| 18 | ID_Pago |
| 19 | Url_imagen |
| 20 | Observacion APP |
| 21 | Monto APP |
| 22 | Monto IA |

No asumir que Bazsoft admite las cinco columnas auxiliares ni que toda fila OPERATIVO está lista para importar. Mantener las excepciones de conciliación y revisión.

### 5.2 Evidencia de aceptación técnica (resultados de TI)

| Control | Resultado |
| --- | ---: |
| Filas operativas | 64.055 |
| IDs únicos | 64.055 |
| Empresa 000: filas informadas con longitud 54 | 327/327 |
| Empresa 003: filas informadas con longitud 54 | 101/101 |
| Longitud mínima/máxima de ambas empresas | 54/54 |
| Longitud distinta de 54 entre informadas | 0 |
| Monto APP distinto | 0 |
| Monto IA distinto con un OCR | 0 |
| Monto IA informado sin OCR único | 0 |
| Empresa vacía rellenada | 0 |

TI confirmó LARGO(A2)=54 en Excel de prueba y publicación en Service. El control de longitud comprende 428 filas con empresa informada, no las 64.055 filas operativas. 002 y 004 no observadas en el resultado DAX; validar cuando existan registros. No consta revisión integral del Excel descargado de Service ni importación del layout final en Bazsoft. No se declara GO de importación universal.

## 6. Continuidad priorizada (no reiniciar trabajo)

| Prioridad | Incremento | Próxima acción y criterio de salida |
| --- | --- | --- |
| 1 | COB-F2.11.7 | Descargar archivo desde Service; verificar 22 encabezados, orden, hora, longitud 54 y exclusiones; validar importación con cliente/Bazsoft y registrar resultado. |
| 2 | COB-F2.10.4B.4 | MotivosRevision (texto multilínea sin formato) y VersionParser (texto una línea), creados según captura en TB_COBRANZA_OCR. Verificar nombres internos, mapear 26.result.MotivosRevision y 26.result.VersionParser en 28, 30 y 41 sin perder mapeos; certificar registros nuevos Procesado/Revisión y fallback/reintento. No consta mapeo ejecutado. |
| 3 | COB-F2.10.4D | Conciliar los dos OCR de prueba no recuperables, confirmar versión efectiva 26/38 y comportamiento del flujo real; verificar duplicidades y representación final en BI. |
| 4 | COB-F2.10.4E | Recuperación histórica de 43 casos: inventario de IDs y adjuntos con acceso autorizado, snapshot/respaldo y dry-run solo lectura; comparar V3.2.2/V3.3.2 contra evidencia; aprobar por fila y actualizar únicamente registro OCR existente con control de concurrencia, idempotencia y auditoría. No replay productivo ni creación de filas duplicadas. Casos ambiguos quedan en revisión. Reconciliar importes/IDs tras actualización. |
| 5 | Seguridad | Rotar credencial privada Google Cloud previamente expuesta en blueprint, revisar exposición de tokens, sanear exportaciones, endurecer autenticación webhook y deduplicación. No registrar secretos ni usar credenciales históricas. |
| Backlog | COB-F2.10.8C | EsPrueba: no implementar hasta aprobación funcional, permisos, formularios e impacto histórico definidos. |
| Backlog | Fechas parciales / refresh | Evaluar año inferido solo con aprobación y trazabilidad (incluido cambio de año); reportes paginados y refresco/endurecimiento según planificación previa. |

## 7. Límites y evidencia

Este checkpoint se basa en las pruebas y confirmaciones aportadas en el hilo de trabajo; no implica nueva ejecución de Power BI, Make, Power Apps ni SharePoint en el turno documental. Los artefactos privados de desarrollo y las evidencias individuales permanecen fuera del repositorio. La publicación está confirmada por TI, no inspeccionada directamente en el servicio. Mantener separadas la entrega técnica, la aceptación del cliente y la certificación de importación ERP. No efectuar cambios productivos ni merge de ramas como consecuencia de este checkpoint.

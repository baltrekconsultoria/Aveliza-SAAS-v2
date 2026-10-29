# Warehouse T2 - Reconciliacion funcional de guia 2026-10-27

## 1. Proposito y fuentes verificadas

Este registro reconcilia documentos versionados de Warehouse T2 con `Aveliza_Almacenes_DespachoT2_Guia_Desarrollo_2026-10-27.docx`, version 1, 27/10/2026. El DOCX fue accesible fisicamente, leido desde OOXML y verificado con `Pages=26` y 25 marcas `lastRenderedPageBreak` (26 paginas); las secciones 8, 9, 10 y 11 y P-A1, P-A2, P-A3, P-B1 a P-B8 estan presentes. No se incorporo el DOCX al repositorio.

Tambien se revisaron `WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md`, `WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md`, `WAREHOUSE_T2_HMI_PARITY_AUDIT.md`, `WAREHOUSE_T2_SALES_ORDER_ELIGIBILITY.md` y `WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md`.

## 2. Estado documental al 29/10/2026

Estados usados: **CONFIRMADO** solo cuando la guia lo etiqueta asi; **DESCRITO POR LA GUIA** cuando expresa comportamiento sin aprobacion inequivoca; **PROPUESTA**, **POR VALIDAR**, **HIPOTESIS** y **PENDIENTE** conservan su significado literal. Esta reconciliacion no implementa ni aprueba producto.

## 3. Matriz de trazabilidad fuente-regla

| ID | Fuente real | Sintesis fiel / estado | Repositorio previo y compatibilidad | Documento afectado / impacto futuro | Incremento principal | Dependencia |
| --- | --- | --- | --- | --- | --- |
| REC-01 | p.21 P-A1, p.14 P41 | Lista=CARGA/movil; fila=ASIGNACION; sistema propone activa y cambio avisa. DESCRITO POR LA GUIA. | Siete paneles eran observados sin semantica: aclarado, no contradiccion QA efimera. | Lists contract, HMI; contrato QA de listas. | F2-R4.2-C | Sin maximo confirmado de siete cargas. |
| REC-02 | p.21 P-A2/P-A3 | Captura directa con carga/asignacion; no pesadas sueltas posteriores; anuladas no suman; promedio ponderado. DESCRITO POR LA GUIA. | Modelo A/B y totales pendientes: superado como hipotesis, no implementado. | Lists/HMI; captura QA contextual. | F2-R4.2-D | PSD-101 A/B vs una asignacion. |
| REC-03 | pp.8,10-11,22 P16, P20-P27, P-B1/B2 | Una pesada=un movimiento origen-destino; destinos distintos requieren pesadas fisicas; cross-dock sin almacen intermedio. CONFIRMADO. Tipos/CHECK nuevos: PROPUESTA. | R2 hablaba de evidencia compartida/efectos multiples: contradiccion aclarada. | R2; validacion de granularidad, no SQL. | F2-VAL-01 | Resolver PSD-101 asociado A y B frente a P-A2. |
| REC-04 | pp.7,16,22 P11-P15, P42/P43, P-B3 | Movil por `id_carga`; vehiculo/placa/ruta atributos; abre EN CARGA y cierra al aprobar liquidacion; DEVOLUCIONES es estado. CONFIRMADO. | Placa/ruta/sesion como identidad era HIPOTESIS. | R2; validacion de identidad y simultaneidad. | F2-VAL-01 | Validaciones detalladas de cierre P-B4 son PROPUESTA. |
| REC-05 | pp.13,16-17 P38-P48 | Guia requiere pedidos aprobados para programar y autorizacion logistica de salida. DESCRITO POR LA GUIA. | `Confirmado` solo elegibilidad de estado: compatible, no equivalente. | Eligibility/source discovery; contrato comercial-logistico. | F2-COM-01 | Congelamiento y modificaciones comerciales. |
| REC-06 | pp.8,11,13,23 P18, P25, P37, P-B8 | Anular/recrear, no borrar: CONFIRMADO. Contramovimiento y matriz de permisos: PROPUESTA. Alertas/bloqueos y "Registrar igual": no clasificados de forma definitiva. | Pendientes R2: se conserva para lo propuesto. | R2/HMI; validaciones y autorizaciones. | F2-VAL-02 | Casos excepcionables y permisos. |
| REC-07 | pp.18-20,22-23 P52-P57, P-B4-B8 | Retorno y liquidacion descritos; tolerancia PROPUESTA; rol de aprobacion fuera/dentro CONFIRMADO. | Formula de merma no definida: permanece pendiente. | R2/reconciliacion; liquidacion QA futura. | F2-LIQ-01 | Contradiccion aritmetica REC-08. |
| REC-08 | pp.18-20,22 P56, indicador p.19, P-B7 | Merma firmada=retornado-teorico; ecuacion de cuadre y el indicador invierten signos. CRG-03: 3150=3098+26+25+1, pero merma firmada=-1. | Sin convencion previa aprobada. | R2; reconciliacion de signos de liquidacion. | F2-LIQ-01 | Decision funcional de convencion, tolerancia y reportes. |
| REC-09 | pp.24-26 P70-P72 | Entidades/granos preliminares; cuatro Excel, carpeta CSV y PPT citados. DESCRITO POR LA GUIA. | No se construyeron esquemas. | R2; discovery documental previo a modelo. | F2-DISC-01 | Materiales no auditados ni disponibles en este incremento. |

### 3.1 Incrementos futuros asociados

Los identificadores de esta tabla son trazabilidad de planificacion. `F2-R4.2-C` y `F2-R4.2-D` ya estaban planificados condicionalmente en el contrato de listas; los demas son **PROPUESTAS PROVISIONALES DE PLANIFICACION**, no incrementos autorizados, compromisos de entrega ni autorizacion para implementar producto.

| Incremento | Objetivo concreto | Tipo | Dependencia para comenzar | Condicion de autorizacion | Estado |
| --- | --- | --- | --- | --- | --- |
| F2-R4.2-C | Modelar en QA, de forma efimera, cargas/listas con semantica validada. | Implementacion QA | Inventario funcional de listas, columnas, relacion y simultaneidad. | Aceptacion funcional explicita de REC-01 y sin levantar STOP GATE. | Planificado previamente, condicionado. |
| F2-R4.2-D | Captura QA directa asociada a carga/asignacion, sin pesada suelta posterior. | Implementacion QA | Resultado de F2-VAL-01 y definicion necesaria de granularidad/PSD-101. | Aceptacion funcional explicita de REC-02; solo estado QA efimero. | Planificado previamente, condicionado. |
| F2-VAL-01 | Validar granularidad una-pesada/un-origen/un-destino, PSD-101, identidad por carga y simultaneidad. | Validacion funcional | Reunion/evidencia funcional de la duena o responsable. | Decision funcional registrada; no disena tablas ni persistencia. | Propuesta provisional. |
| F2-VAL-02 | Clasificar validaciones bloqueantes, alertas excepcionables, anulacion, roles y "Registrar igual". | Validacion funcional | Criterios del responsable funcional y matriz de roles. | Decision funcional registrada; CHECK, contramovimiento y permisos siguen sin implementar. | Propuesta provisional. |
| F2-COM-01 | Definir contrato entre estado comercial, pedido aprobado, congelamiento y autorizacion de carga/salida. | Validacion funcional | Evidencia del flujo comercial/logistico y responsable de negocio. | Equivalencias aprobadas explicitamente; no cambia `eligibleByStatus` sin autorizacion posterior. | Propuesta provisional. |
| F2-LIQ-01 | Reconciliar ecuaciones, signos, CRG-03 y tolerancia de liquidacion. | Validacion funcional | Decision funcional sobre convencion de merma y ejemplos corregidos/confirmados. | Convencion aprobada explicitamente; no corrige formulas productivas. | Propuesta provisional. |
| F2-DISC-01 | Auditar los cuatro Excel, CSV y PPT citados por P72. | Discovery documental | Acceso verificable a cada material. | Fuentes disponibles y alcance de lectura autorizado; no deriva esquema sin validacion posterior. | Propuesta provisional. |

## 4. Matriz de contradicciones y ambiguedades

| ID | Hechos | Estado / tratamiento |
| --- | --- | --- |
| AMB-01 | PSD-101 se asocia a pedidos A y B (p.20), mientras P-A2 dice captura con `id_asignacion` singular. | PENDIENTE; no se infiere asignacion compuesta ni se divide la pesada. |
| AMB-02 | `merma=retornado-teorico=-1`; la ecuacion requiere para CRG-03 `+1`; el indicador p.19 usa `teorico-retornado`. | PENDIENTE; tres convenciones incompatibles. No escoger formula. |
| AMB-03 | P25 enumera fallos y "Registrar igual", sin identificar cuales bloquean inequivamente. | PENDIENTE; no introducir validaciones. |
| AMB-04 | P-B4 presenta bloqueos/saldo cero como PROPUESTA, aunque identidad y cierre estan confirmados. | PENDIENTE; no promoverlos. |
| AMB-05 | Siete listas son visibles, pero la guia no confirma siete cargas simultaneas. | PENDIENTE; no fijar limite. |

## 5. Impacto sobre el diseno QA existente

| Superficie QA actual | Impacto documental | Limite |
| --- | --- | --- |
| Bandeja efimera de capturas | No equivale al modelo descrito carga/asignacion; debe conservarse como QA. | No se cambia HMI ni datos. |
| Siete paneles | Ahora tienen descripcion funcional de carga, no contrato visual completo. | Sin columnas, maximo, permisos o persistencia. |
| `eligibleByStatus` | Continua exclusivamente por `Estado_venta=Confirmado`. | No equivale a pedido aprobado/autorizacion de salida. |
| Modelo R2 | Identidad por carga y movimiento uno-a-uno reemplazan hipotesis previas. | Sin tablas, SQL, ledger, stock ni estados implementados. |

## 6. Dependencias funcionales pendientes

1. Resolver AMB-01 y AMB-02 con la duena/funcional.
2. Definir congelamiento comercial, pedido aprobado y autorizacion real de carga/salida.
3. Clasificar bloqueos frente a alertas excepcionables y "Registrar igual con motivo".
4. Confirmar tipos de pesada, CHECK, contramovimientos, permisos y tolerancia; hoy son PROPUESTA.
5. Auditar los cuatro Excel, CSV y PPT citados antes de derivar modelo de datos.

## 7. Secuencia recomendada de incrementos futuros

1. Resolucion funcional de ambiguedades, signos y estados; sin codigo.
2. Discovery de materiales anexos y matriz de reglas aprobadas.
3. Contrato QA de carga/asignacion, listas y validaciones, solo tras aprobacion.
4. QA efimero de HMI y liquidacion, si se autoriza expresamente.
5. Cualquier diseno persistente solo despues de levantar el STOP GATE.

## 8. STOP GATE y condiciones de autorizacion

Quedan prohibidos cambios de codigo, UI, fixtures, pruebas, SQL, migraciones, Supabase, Edge Functions, Graph, SharePoint, RS232, stock, ledger, persistencia, produccion, commit, push, PR o despliegue. Para avanzar se requiere confirmacion funcional explicita de las dependencias de la seccion 6; la guia no es autorizacion productiva.

## 9. Resumen de cambios documentales

Se anadieron referencias de reconciliacion historica a los cinco Markdown versionados y este registro central. Se conservaron las reglas anteriores, identificando las hipotesis aclaradas, sin promover PROPUESTA o POR VALIDAR a CONFIRMADO.

**Estado: READY FOR DOCUMENTARY REVIEW.** No es APPROVED ni CLOSED.

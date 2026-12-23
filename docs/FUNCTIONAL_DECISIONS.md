# Decisiones funcionales

**Corte. 24/11/2026.** Los acuerdos se registran con el alcance explícito de su fuente. Las [reglas de negocio](BUSINESS_RULES.md), las [especificaciones](specs/README.md) y las [observaciones de F1](CLIENT_OBSERVATIONS_DECISIONS.md) conservan el detalle de cada dominio.

## Acuerdos documentados

| Tema | Regla o decisión | Evidencia y alcance |
| --- | --- | --- |
| Elegibilidad de venta | El flujo nuevo de despacho/pesaje T2 usa pedidos Confirmados. Pre-venta queda fuera de su elegibilidad. | [Rebaseline F2, con enlace a R2.1](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/ee46ca5/docs/WAREHOUSE_T2_REBASELINE_V11.md). |
| Pesada y movimiento | Una pesada representa un movimiento físico. En cross-dock, la misma pesada respalda la salida T1 y la entrada T2. | [Modelo conceptual R2.1](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/ee46ca5/docs/WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md). La conciliación operativa y la merma mantienen preguntas abiertas. |
| P01 · Unidad de stock | La cantidad principal se expresa en aves por producto y se mantiene control de jabas. | [Confirmación P01](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/abb4789/docs/db02e/DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md). Catálogo de condición, kg, merma y validación operativa requieren su propio cierre. |
| P02 · Constancia de vacío | El cliente realiza la certificación física. El Auxiliar o el Chofer puede registrarla digitalmente si tiene permiso sobre la carga. | [Confirmación P02](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/abb4789/docs/db02g/DB02G_P02_RECORDER_CONFIRMED_20261120.md). Identidades, trazabilidad, correcciones y duplicidad pendientes de validación. |
| P06 · Herencia de permisos | Las capacidades específicas de Chofer confirmadas se heredan entre cargas consecutivas en el alcance de la asignación vigente. | [Confirmación funcional](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/abb4789/docs/db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md) y [decisiones de TI](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/abb4789/docs/db02l/DB02L_P06_TI_DECISIONS_APPROVED_20261120.md). El diseño ratificado distingue revocación por carga y por subárbol. Activación operativa pendiente. |
| Despacho B3B | El guion local registra Almacén T2 como origen funcional, flota T2 propia, sobrecarga con aceptación, densidad acreditada y reversión hasta autorizar salida. | Checkpoint local `bb097df` y guion privado del 23/11. Confirmar la vigencia y aceptación de cada escenario con el funcional antes de usar el resultado para cerrar el hito. |

## Confirmaciones del 23/12/2026 (responsable funcional)

- Los pedidos aparecen por la fecha de despacho de SharePoint.
- Las cantidades vigentes son las columnas cantidad, cantidad hembra y cantidad macho; no las de preventa.
- No se requiere un estado comercial «Confirmado» ni un evento adicional.
- El pesador puede crear pedidos adicionales seleccionando al cliente; sus cantidades salen de las pesadas reales.
- Pendiente de implementar en el backend comercial y de pedidos adicionales (Codex). Actualiza la fila «Data y funcional» de abajo en cuanto a fecha y cantidades; el mapeo y la elegibilidad restantes siguen abiertos.

## Pendientes de confirmación

| Quién confirma | Decisión pendiente |
| --- | --- |
| Funcional · Compras/Almacén | Catálogo de envases, tara y procedencias de jabas. Catálogo de condición y disponibilidad, conciliación en kg y merma. Criterios de stock libre y agrupación por jabas y densidad. |
| Funcional · Despacho | Homologación de zonas, hojas M1/M2, tope de asignación y excepciones, estado y visibilidad de pedidos despachados, remanentes, entrega en sede y trazabilidad de devoluciones a pedido y stock. |
| Funcional · Operación T2 | Elegibilidad y vigencia de camión/chofer, capacidad desconocida, compatibilidades y ajustes de foco y teclado por puesto. |
| Funcional y TI | Evidencia de identidades autorizadas, permiso por carga, manejo de constancias duplicadas/corregidas y validación P06 con JWT y revocación efectiva. |
| Funcional · T1 | Política de reasignación de chofer, unidad y carreta una vez iniciada la operación física. |
| Data y funcional | Fuente y contrato comercial de SharePoint para la integración operativa, incluidos mapeo, cantidades y elegibilidad. |

Registra cambios futuros con fecha, alcance, rol que confirma, evidencia saneada y documento que la decisión actualiza. Conserva las aprobaciones técnicas y de ejecución en su propio contexto.

- 23/12, AVZ-FUN-04D: aprobadas doce relaciones de pollo como correspondencias sintéticas de la jornada 03/12 contra `QA-DEMO-E4`. No constituyen homologación comercial; no incluyen gallina ni líneas sin cantidades.
- 23/12, AVZ-FUN-06A: el responsable confirmó que el pesador crea directamente el pedido adicional desde Pesadas, eligiendo cliente; productos y cantidades salen de las pesadas registradas; queda vinculado a pesadas, ticket y carga; no requiere registro previo en Comercial. Las condiciones de pago se definirán en el futuro módulo de Ventas.

# F2-LIVE.43A — gobernanza y preparación de alcance

Base `a9f1de651e39ad4c186b9227e092fb0351585fc1`, CI 47873681443. Se contrastaron los tres documentos de `docs/governance-simplification`, commit `edc41b1774f366d26f335d836222e2ab2bcc580d`. El commit documental concurrente `eefbb33a4ea9e9faba124705003dbcd2d31b61dd` ya incorporó la gobernanza y actualizó la matriz y el estado global; se conserva su revisión posterior junto a este cambio funcional. La matriz distingue restricciones históricas, delimitadas, vigentes y pendientes. La simplificación no constituye autorización de lectura, despliegue o escritura y no elimina controles específicos vigentes.

`authorizedDayScope.ts` reúne la comparación de fechas civiles válida e inclusiva. El alcance aplicado a los lectores sigue estrictamente en 01/12/2026; una función pura para rangos se prueba con datos ficticios y **no** concede acceso. No existe configuración de navegador, variable de entorno o rango remoto activable por el usuario. No se han autorizado ni consultado otras fechas.

## Integraciones y decisiones pendientes

- Pedidos: `AutomaticVerifiedOrders` pide candidatos por jornada y verifica detalle por ID; `VerifiedSalesCandidates` valida el DTO. El detalle previo al filtro de fecha no tiene selectividad server-side acreditada. Data confirma pendientes la fuente autoritativa de concesiones por identidad, jornada y pedido y la decisión de si debe impedirse también la lectura interna fuera de alcance. Debe entregar autorización/ámbito y contrato selectivo certificado antes de ampliar la lectura o reemplazar el control actual. Mantener progreso, límite, cancelación, revocación y aislamiento.
- Rutas: `T1SupplyContext` usa el transporte NET-09 limitado por rol, fecha y sesión. El alcance efectivo debe ser certificado individualmente por servidor; concesiones históricas constan vencidas. El nuevo helper no concede acceso a rutas ni modifica los permisos de administrador.
- Compras: `PurchaseBalanceConnected` y `loadPurchaseDraft` son puntos de adaptación; la RPC histórica tiene alcance y vencimiento específicos y no se activa aquí. Compras v2 necesita contrato y autorización efectivos. No deducir la identidad de líneas ni la recepción física.
- Programación/ejecución: `operationalContracts.ts` y `operationalProgramStore.ts` preparan frontera, versiones y errores, sin endpoint real. Persistencia, permisos, concurrencia, disponibilidad física, correcciones y cierre siguen sujetos a certificación por Data/TI y reglas de Roberto.

Cada lectura podrá integrarse por separado una vez autorizados identidad, fechas, datos, entorno y vigencia y certificado su contrato; no depende por definición de sincronizar todo SharePoint. Una autorización funcional de rango no acredita la selectividad técnica ni sustituye permisos server-side. El saldo físico y las equivalencias UND/JABAS siguen sin inferirse. Los paquetes y staging de .40A y .42A no se modificaron.

## Comprobaciones

Las pruebas focalizadas verifican rango sintético inclusivo, fechas inválidas y que el único día activo no se amplía; cubren cancelación, vista inactiva, sesión, revocación y respuestas tardías en los lectores existentes. La regresión integrada conserva asignaciones, tickets y aislamiento. El CI debe asociarse al SHA exacto del commit. Data confirmó que el contrato de alcance sigue pendiente; no se modificaron sus archivos ni servicios.

Tras autorización de Roberto y Data: obtener el contrato server-side concreto y su prueba de alcance/revocación; implementar su adaptación individual y pruebas negativas; integrar y certificar un nuevo SHA; acordar aceptación conectada y, solo posteriormente, solicitar autorización de publicación. No activar lectores generales ni ampliar fechas mediante el helper local.

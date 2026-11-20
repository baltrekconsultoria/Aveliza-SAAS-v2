# DB-02-F | Decisión confirmada: devolución inicialmente pendiente de revisión

> **FLUJO DIRECTO CONFIRMADO (2026-11-20):** [Auxiliar o Administrador pueden evaluar y habilitar directamente](DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md) una devolución que inicialmente está pendiente. No se exige inspección separada ni segunda aprobación; debe existir acción explícita del responsable, no habilitación automática.

> **ACTUALIZACIÓN FUNCIONAL POSTERIOR (2026-11-20):** [Auxiliar y Administrador podrán revisar y habilitar devoluciones](DB02F_RETURN_REVIEW_AUTHORITIES_CONFIRMED_20261120.md) de momento, manteniendo permiso explícito por cuenta/ámbito y sin crear nuevos roles. Las frases históricas de esta página que dicen «responsable no confirmado» quedaron **resueltas solo para la acción revisar/habilitar**; restricciones, evidencia exigida y aplicación real JWT/RLS permanecen pendientes. La devolución continúa inicialmente «Pendiente de revisión».

**Fecha:** 2026-11-20 (Perú).  
**Fuente:** respuesta del interlocutor del proyecto: «Debería quedar inicialmente como pendiente de revisión».  
**Estado:** **CONFIRMADO FUNCIONALMENTE PARA DEVOLUCIONES**, sin aprobación de categorías comerciales restantes ni autorización de despliegue.

## Regla confirmada

1. **Toda mercancía que se registre como devolución** debe ingresar a Aveliza con disponibilidad comercial **«Pendiente de revisión»**; no puede volver a ofrecerse para venta de forma automática.
2. La devolución **sí integra las existencias físicas** con sus dos cantidades separadas: jabas y aves, identificadas por producto, condición y procedencia disponible. Que no sea vendible no significa que haya desaparecido del camión o almacén.
3. Registrar retorno, transferencia directa T2→T2 o recolocación **no libera comercialmente** las aves devueltas. Esas operaciones siguen su flujo físico y sus permisos propios; una transferencia de cantidades no implica pesada nueva.
4. Para permitir una venta posterior se necesita **una revisión expresa** y una decisión registrada por alguien autorizado. **Quién la realiza, qué evidencia exige y qué estados finales se usan siguen pendientes**.
5. La certificación física de camión vacío por el cliente, la reconciliación de stock y la autorización de segunda salida por Auxiliar son **tres controles independientes**. La disponibilidad comercial no sustituye ninguno.
6. La regla confirmada aplica a **devoluciones**, no establece automáticamente la disponibilidad inicial de mercancía que nunca fue devuelta. El prototipo QA comienza también otras partidas en pendiente por prudencia; esa conducta **no queda ratificada por esta respuesta**.
7. CONTROL sigue siendo auditoría sin cambios a stock, liquidación ni disponibilidad comercial automática.

## Criterios de aceptación de negocio (pendientes de implementación integrada)

| ID | Escenario | Resultado esperado |
|---|---|---|
| F-01 | Se registran 5 jabas/80 aves devueltas de P | Existencia física +5/+80; disponible para venta 0; partida «Pendiente de revisión» |
| F-02 | Se registra la devolución de un producto que antes estaba habilitado | La línea devuelta conserva procedencia y se separa; **no hereda automáticamente disponibilidad** |
| F-03 | Chofer mueve una devolución pendiente a otra carga autorizada | Se traspasan jabas y aves según regla física, pero **no se libera comercialmente** |
| F-04 | Usuario sin facultad intenta habilitar devolución | Denegado; jabas, aves y estado permanecen |
| F-05 | Responsable facultado revisa y habilita con motivo | Deja actor, fecha, motivo y versión; no crea aves/jabas ni movimiento físico |
| F-06 | Reintenta la misma decisión de revisión | No cambia disponibilidad por segunda vez |
| F-07 | C-001 tiene devolución pendiente en camión y no ha transferido todo | No pasa control de saldo físico cero aunque ninguna ave esté disponible comercialmente |

**Importante:** F-01 a F-07 son criterios de aceptación; el simulador Node solo demuestra una parte. No afirmar pruebas de F-03 ni F-07 contra un ledger real.

## Estado de gates

- **P01:** queda **confirmada** la regla «toda devolución inicia pendiente de revisión». P01 sigue **ABIERTO** por catálogo de condiciones comerciales, responsable/requisitos de habilitación, papel de kilogramos/merma y casos físicos excepcionales.
- **P02:** sigue pendiente quién registra digitalmente la certificación que efectúa físicamente el cliente.
- **P06:** el Administrador asignará permisos usando los cinco roles actuales; continúa pendiente la facultad concreta de revisión comercial por actor/carga, JWT y RLS en staging aprobado.
- **P07/P08:** sin staging creado/autorizado; no migraciones ni escrituras en Supabase real.

**Consecuencia de diseño:** mantener separados el estado físico/contable y la disponibilidad comercial; la transición de «Pendiente de revisión» a otra clasificación **requiere autorización**, no debe producirse por una operación de entrega, transferencia o retorno.

# NET-09 / D3.1 — decisiones y propuesta documental

**Fecha:** 30/11/2026. **Fuente:** respuestas de Data/TI y del responsable funcional comunicadas por el operador. **Base documental:** `afdb00b8e703ad831fdd67553131d37a9020ce56`. Copia local no publicada: D3.2B autorizado y construido parcialmente en repositorio independiente; ver [checkpoint D3.2B](NET09_D3_2B_CHECKPOINT_20261130.md). Sin intervención productiva. [D3.0](NET09_D3_0_PREFLIGHT_20261129.md) conserva inventario, dependencias y pruebas propuestas; este documento no lo repite.

## Decisiones y límites

- Data/TI confirmó que el punto 1 puede seguir y pidió consolidar ambos desarrollos. Se registra aceptación técnica de las evidencias combinadas en el alcance presentado: negativo alojado posterior a revocación y pruebas sintéticas, con las limitaciones de [matriz F6](NET09_F6_MATRIZ_Y_F7_20261129.md). No convierte el negativo alojado durante grant vigente no concluyente, limpieza de datos reales o respuesta tardía real en pruebas observadas; tampoco acredita F6 integral ni autoriza publicación.
- Data/TI delega a nuestro frente la responsabilidad única de consolidación técnica. Indica que no tocará la plataforma el 30/11/2026; no acredita congelación técnica ni ventana exclusiva. Data/TI mantiene responsabilidades de su planificación, worker, ingestión, migraciones y conciliación PERSIST-07; la delegación no las transfiere.
- Tras conversar por privado con funcional, el operador comunica que aprecia conformidad para continuar y facilitar una versión web para evaluación. Se registra como interpretación comunicada, no cita textual ni aceptación funcional definitiva. Se busca una futura versión privada integrada para evaluación, sin autorización de publicación o intervención de Netlify en este corte.
- Funcional solicita asignar jabas al tráiler, reorganizar el pedido en Hoja, verlo en Tablero y comprobar su llegada a Pesadas; indica que hoy las vistas están aisladas. **La evaluación y aceptación funcional integral siguen pendientes.** La interpretación comunicada permite continuar con análisis D3.2A conforme a la instrucción del operador; no acredita conformidad expresa independiente sobre la separación ni cierra el recorrido.

## Contraste funcional

Las clasificaciones distinguen piezas QA existentes de un flujo operativo acreditado. Fuentes: código en `912a1a3` y contratos [INT-02](F2_T2_INT02_CONTRATO_DOMINIO_20261124.md), [INT-03](F2_T2_INT03_INVENTARIO_RESERVAS_20261124.md), [dependencias INT-04B](F2_T2_INT04B_DEPENDENCIAS_Y_DECISIONES_20261124.md) y [plan de persistencia T2](F2_T2_PERSISTENCIA_PLAN_20261125.md). Sin ejecución funcional nueva ni captura aportada en este corte.

| Observación | Clasificación | Evidencia y pendiente |
| --- | --- | --- |
| Teclado parcial solo bajo solicitud | Defecto respecto a la regla solicitada | `WarehouseT2BoardPartial.tsx` muestra el teclado cuando la línea es asignable, sin solicitud adicional; precisar con funcional si abrir el panel ya constituye solicitud. Afecta también el ajuste. |
| Cantidades parciales en jabas | Defecto respecto a la regla solicitada | El mismo componente permite aves y jabas QA si hay equivalencia; ajuste usa unidad nativa. Precisar conversión, densidad, saldos y tratamiento de líneas en aves/KG sin alterar unidades físicas del contrato. |
| Distribución según captura funcional | Requerimiento por precisar | Existe `WarehouseT2QaNumericTouchPad.tsx` con cuadrícula; la captura no forma parte de este corte, por lo que no se puede verificar correspondencia ni declarar defecto visual. |
| Tipo de jaba y continuidad en Pesadas | Integración pendiente | Hay modelo multicaja QA y HMI; el contexto NET-09 presenta jaba no acreditada. Falta fuente/catálogo, selección y vínculo continuo por ticket/pesada; no inferirlos de la pantalla. |
| Selección de almacén y stock anterior | Integración pendiente | El contexto QA muestra ambos como referencias sin selección operativa; INT-03 modela ubicaciones y stock, sin acreditar fuente o saldo real. Acordar procedencia, corte y reglas. |
| Sustitución de REPORTE DE STOCK.xlsx de SharePoint | Requerimiento por precisar | Sustitución futura: acordar autoridad del dato, conciliación, corte inicial y transición; no confundir réplica de ventas con inventario físico ni prometer sustitución en D3. |
| Almacén temporal alimentado por recibos | Existente en contrato QA; integración pendiente | INT-03 contempla RECEIVE idempotente y TEMPORAL; no acredita ingesta o saldo productivos. TEMPORAL no reservable por defecto; decidir reglas y fuente antes de habilitar. |
| Asignación → tráiler → Hoja → Tablero → Pesadas | Integración pendiente | Hay tablero/asignación y hoja de redistribución QA en memoria y contratos PERSIST; funcional reporta aislamiento. No se acredita flujo continuo ni persistencia operativa. Concretar identidad de línea/carga, propagación, reordenación y criterios E2E. |

## Propuesta de candidato integrado — futura, sin ejecutar

- **Base:** elegir explícitamente entre partir de `development` y portar cierre transitivo revisado, o partir del corte integrado Data y reconciliar NET-09 y lo necesario de development. Primera reduce alcance potencial pero puede omitir dependencias; segunda conserva mejor contexto Data pero puede arrastrar cambios no aprobados. Comparar contra D3.0 antes de elegir. No promover rama publicadora ni draft directamente; no usar sus diferencias como lista automática de cambios.
- **Responsables:** nuestro frente conduce diseño, candidato aislado, revisión de dependencias, evidencia y coordinación; Data/TI conserva decisiones de su dominio y revisión de reconciliación; funcional define y acepta escenarios integrales. Responsable concreto de ejecución/revisión y sustituto por nombrar; publicación, si alguna vez procede, requiere responsable y autorización propios.
- **Dependencias:** fijar SHAs, grafo transitivo NET-09/Auth, lockfile y CI; diseñar rutas, entradas, assets, CSP, privacidad, Functions/Edge y recuperación NET-08/NET-09. Reconciliar semánticamente documentos y planificación Data. No modificar ni utilizar la rama publicadora como base operativa automática.
- **Preservación:** mantener acceso y comportamiento NET-08; alcance de lectura NET-09; ambas migraciones P07 con blobs idénticos en los cortes Data y NET-09, cada una una sola vez; migración formal NET-09 ya instalada según F5B, sin editar, renumerar, reaplicar ni repair. D3.0 contiene hashes y límites; comprobar historia y catálogo por canal autorizado en fase posterior, sin inferirlos del árbol Git. P07 cerrado, P06 OFF, SEC-01 independiente.
- **Fuentes:** ventas SharePoint/Power Apps y réplica P07; rutas/compras T1 de sus contratos; stock físico solo de recibos/movimientos acreditados. Ninguna fuente sustituye a otra; NET-09 T1 no consume réplica de ventas ni hereda su umbral de frescura.
- **Certificación posterior:** CI y pruebas sintéticas del candidato exacto, regresión NET-08/NET-09, autenticación, aislamiento, expiración/revocación, errores y respuesta tardía; build y cabeceras/rutas/privacidad/Functions efectivos, recuperación practicable y smoke autorizado. Cambiar empaquetado exige certificar nuevo artefacto. La aceptación de evidencias combinadas no convierte pruebas sintéticas en alojadas. Certificación P07 y activación siguen en su ruta independiente.

## Decisiones antes de autorizar D3.2B

1. Alternativa B, alcance y condiciones D3.2B aprobadas por el operador el 30/11. La construcción local se registra en [D3.2B](NET09_D3_2B_CHECKPOINT_20261130.md); no implica autorización de integración remota o deploy.
2. Responsables nominales de ejecución y revisión, criterios de convivencia, parada y recuperación; coordinación vigente con Data y revisión de SHAs.
3. Precisar con funcional el alcance y los límites del futuro examen web; la conformidad expresa para separar consolidación de aceptación integral sigue sin acreditarse como tal.
4. Autorizaciones posteriores separadas para entorno privado, datos y accesos, eventual draft, concesiones o publicación. Resolver el error global TypeScript/fixture Deno y gates de CI según el candidato, sin cambiar P06 por inferencia.

## Incrementos funcionales posteriores

Concretar con funcional captura y comportamiento del teclado, jabas y densidad; identidad y secuencia del flujo de tráiler a pesada; catálogo de envases; fuente, inicialización y conciliación del stock, reglas TEMPORAL y sustitución del Excel. Reutilizar contratos y roadmap T2/PERSIST, acordando prioridades y pruebas E2E; no convertir estos pedidos en implementación o ampliación de D3.2 por defecto. GO integral sigue sujeto a aceptación funcional, seguridad, permisos, fuentes y certificación correspondiente. SP-12 sigue NO-GO.

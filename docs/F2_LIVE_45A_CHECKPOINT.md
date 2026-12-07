# F2-LIVE.45A — integración conectada pendiente de contrato

Base `40b57b1daae2354d7bc0129ad08f35fb0244ffa6`, CI 47882117375. Roberto aceptó noviembre como período funcional inicial; la definición de límites, identidad y habilitación técnica está pendiente. Juan dispone de acceso administrativo, lo que no concede por sí mismo permisos a la aplicación. No se activó ningún servicio ni se ampliaron los lectores.

Codex 2 informó preflight de solo lectura: lector P07 v13 y stock v2 aparecen activos con JWT, pero no certifican selectividad ni cobertura; rutas conservan RPC de fecha y detalle bajo concesiones individuales. No se ha entregado todavía un DTO ampliado certificado; compras v2 y programación persistente siguen pendientes. Estos son estados comunicados por Data, no una prueba conectada de este frontend. Se solicitó a Codex 2 el contrato de cada fuente con formatos, errores, cobertura, vigencia y revocación.

## Puntos de conexión

| Fuente | Punto existente | Condición anterior a activar |
|---|---|---|
| Pedidos | `AutomaticVerifiedOrders`, `VerifiedSalesCandidates`, `authorizedDayScope` | Contrato selectivo server-side de identidad y jornada, autorización y semántica de detalle individual; mantener verificación, revocación y limpieza. |
| Rutas | `T1SupplyContext` y transporte NET-09 | Concesiones específicas vigentes y contrato probado por fecha/identidad; no inferir compras o recepción desde rutas. |
| Compras | `PurchaseBalanceConnected`, `loadPurchaseDraft` y `purchaseDraftContract` | DTO final de líneas y vínculos acreditados; el lector histórico tiene alcance limitado y no está montado en el recorrido actual. |
| Almacén | vista de stock y lector existente, hoy excluido del recorrido acotado | Alcance autorizado y contrato de fecha/frescura y disponibilidad; un archivo global paginado no equivale a consulta selectiva. |
| Programación | `operationalContracts`, `operationalProgramStore` | Persistencia, autorización, revisiones, concurrencia y contratos de ejecución certificados; no usar memoria como estado productivo. |

Las fuentes deberán conservar estados y errores independientes. Una denegación individual no debe presentarse como ausencia de datos de las demás fuentes; una pérdida de identidad o autorización de la sesión sí debe limpiar información privada según los controles existentes. Grilla muestra cantidades comerciales originales; la distribución conectada y las equivalencias siguen bloqueadas. Asignación y pesadas de evaluación conservan su estado solo durante sesión autorizada.

## Aceptación posterior, aún no autorizada

Antes de cualquier lectura: Data/TI debe fijar identidad individual, fuente, fechas, vigencia, cobertura y operaciones permitidas; comprobar que el contrato server-side corresponde al cliente integrado. Usar una identidad de evaluación autorizada y otra sin alcance cuando estén aprobadas; no emplear credenciales administrativas como sustituto.

Por fuente y jornada autorizada: comprobar respuesta válida y cobertura; una fecha fuera del alcance y un usuario denegado; 401/403 y concesión vencida o revocada; limpieza al cambiar identidad/cerrar sesión; cancelación y respuestas tardías. Registrar únicamente resultados saneados, sin datos comerciales en Git. Comparar Compras y Grilla como datos de fuente independientes; recorrer Asignación y Pesadas solo como simulación hasta que las operaciones estén certificadas. No interpretar falta de resultados como cobertura completa, stock físico o autorización.

Regresiones locales focalizadas: gestor de programación, sesión/denegación/cancelación de compras, carga de rutas y límites de sesión de ventas. Son pruebas sintéticas; no certifican permisos alojados ni un nuevo contrato. El siguiente incremento integrará cada DTO cuando Codex 2 confirme su estabilidad y alcance, con pruebas negativas propias; no requiere esperar la sincronización histórica completa.

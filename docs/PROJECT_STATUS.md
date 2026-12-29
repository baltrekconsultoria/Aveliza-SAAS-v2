# Estado del proyecto Aveliza

> **Corte vigente de Fase 2 (despacho): [24/12/2026](ESTADO_20261224.md).** Lo que sigue es el corte anterior.

**Gobernanza vigente desde el 07/12/2026:** [adopción GOV-SIMPLIFY-05](GOV_ADOPTION_20261207.md).

**Corte: 07/12/2026 (Lima), GOV-SIMPLIFY-04.** Estado documental F2/T2 y backend compartido; no equivale a GO productivo. [Corte anterior del 26/11](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/PROJECT_STATUS.md).

## Decisión de Data — alojamiento

Vercel es el destino actual de Fase 2. Netlify queda en pausa: sus certificaciones específicas no son dependencia de Vercel. Mantener controles equivalentes del destino efectivo (Auth, privacidad, rutas, CSP, servicios, artefacto y recuperación). No eliminar proyectos ni trasladar otros módulos por inferencia. Supabase compartido es backend; SharePoint/Power Apps es fuente comercial oficial y Supabase conserva réplica operacional.

## Referencias de integración

| Referencia | Estado |
| --- | --- |
| development | c1076d0c375d8109170eaacef6d9cd8adbce23f0; rama canónica, no último código F2. |
| Candidato F2 | integration/f2-net09-persist07-candidate-20261130; base funcional a9f1de651e39ad4c186b9227e092fb0351585fc1, [F2-LIVE.42A](F2_LIVE_42A_CHECKPOINT.md). |
| CI anterior | [47860487033](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/47860487033) SUCCESS para 19b3022; no certifica runtime alojado. |
| CI 42A | [47873681443](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/47873681443) en ejecución al consultar; no se presume PASS. |
| Publicación previa | F2-LIVE.37 SHA cb769917, [CI 47726134652](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/47726134652) SUCCESS; [checkpoint](F2_LIVE_37_CONTINUIDAD.md) reporta deployment dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs READY en https://avelizafase2.vercel.app el 06/12. Evidencia operador, no verificada directamente: MCP no lista proyecto en equipo accesible. |
| F2-LIVE.40A / 42A | Preparación de entrega y alineamiento de cuatro vistas; no consta publicación de estos incrementos. |
| Gobernanza | PR [#57](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/57) abierto al corte; 01/02/03 y 04 se incorporan a candidata con este cambio documental; no merge de código a development. |

## Supabase — revisión administrativa SELECT-only, 07/12

Historial y catálogo consultados. Controles SQL P06 read/write/evidence y worker P07 **OFF**. No se consultaron datos comerciales ni secretos.

| Esquema | Tablas | RLS habilitada |
| --- | ---: | ---: |
| net09_t1_private | 1 | 1 |
| persist06_cloud_gate | 10 | 10 |
| persist06_cloud_inventory | 15 | 15 |
| persist06_cloud_ops | 27 | 27 |
| persist07_sales | 13 | 13 |
| persist07_sales_api | 1 | 1 |
| t2 | 15 | 15 |

RLS activa no certifica políticas ni acceso efectivo. Auditoría previa del mismo día identificó RPC p07_review_reception_read/write, p07_sales_orders_read, p07_sales_candidates_read, p07_sales_apply_page y contratos reception_command/receipt/snapshot; evaluar reutilización y alcance. Réplica instalada no acredita frescura, contenido, cobertura o worker activo. Concesiones T1: 22 registradas, 0 vigentes, 21 vencidas sin revocación; siete de evaluación aún no individualizadas.

### Conciliación de migraciones

97 instaladas, 90 archivos en candidata 19b3022; diff posterior 42A no cambia migraciones. 90 coincidencias por versión, cero exclusivas Git, siete exclusivas del historial alojado respecto a candidata:

| Versión | Nombre |
| --- | --- |
| 20261201154515 | p07_individual_sales_read |
| 20261201195315 | p07_reconciliation_lookup_indexes |
| 20261201200539 | p07_reconciliation_match_indexes |
| 20261201204126 | p07_verified_order_candidates |
| 20261202150801 | p07_incremental_detail_baseline |
| 20261202192822 | p07_detail_baseline_explicit_plan |
| 20261204190915 | net09_six_pairs_purchase_read |

Comparación por versión, no contenido/hash. Recuperar originales de ramas/custodia autorizada y certificar cadena reproducible antes de cambios de esquema o pruebas dependientes; no reaplicar, editar, renumerar ni reparar historial. No bloquea desarrollo independiente.

## Estado por frente

| Frente | Estado | Siguiente acción |
| --- | --- | --- |
| F1 Compras/T1 | Base operativa existente; regresión integral del nuevo corte pendiente | Preservar T1; renovar solo siete concesiones de evaluación tras validar identidad, rutas y vigencia. |
| SharePoint/P07 | Réplica y controles instalados; worker OFF; Delta offline PASS previo | Conciliar versiones, identidad, cobertura, frescura, retención y sync. SP-12 conserva bloqueo específico en [handoff](handoff/F2_SHAREPOINT.md). |
| Ventas | Diez pedidos históricos del 01/12; candidatos por fecha, detalle por ID | Ratificar alcance y autorización/selectividad server-side; no afirmar cobertura completa. |
| Compras y stock | Lectores/demo existentes; grants T1 vencidos; reporte global no prueba stock histórico | Autorizar lectura global si corresponde, etiquetar frescura y acreditar stock físico/fuentes. |
| Grilla, asignación, pesadas | 38–42A: historial en memoria, protección de pesadas, avance, incidencias, traslado explícito y edición de fila en demo; CI 42A pendiente al corte | Mapear UI a RPC/tablas P06/P07; cubrir transacciones, recarga, concurrencia, idempotencia y recuperación aislada. |
| Recepción, despacho, reparto | Infraestructura P06/P07 instalada, gates cerrados; contratos sintéticos previamente validados | Conciliar fuentes, identidad/grants, ámbito real y aceptación integral. |
| Correcciones y cierre | Simulados, no conciliación real | Funcional debe definir devolución, anulación y cierre; no liberar saldo por simulación. |
| Vercel | Destino elegido; publicación anterior reportada | Verificar cuenta/proyecto, versión, artefacto y smoke autorizado; 40A/42A no acreditados publicados. |
| GO operativo | Pendiente | Aceptación integral, seguridad, respaldo/recuperación y aprobación aplicables. |

## Prioridades y límites

[Roadmap](ROADMAP.md), [handoff](HANDOFF.md) y [matriz de vigencia](GOV_RESTRICTIONS_REVIEW_20261207.md). Continuar desarrollo autónomo de contratos/UI y pruebas sintéticas. No activar gates/worker, ampliar permisos ni desplegar por este corte. Mantener RLS, mínimo privilegio, separación sintético/productivo, protección T1, integridad y no escribir datos comerciales a SharePoint.

Limitaciones: inventario focalizado, no auditoría completa de políticas/RPC/usuarios, ni comprobación directa Vercel o datos comerciales. No certifica GO operativo. Cambio documental, sin modificar código, infraestructura, migraciones o workflows.

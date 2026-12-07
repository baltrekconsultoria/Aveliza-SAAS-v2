# GOV-SIMPLIFY-03 — Vigencia de restricciones

Corte documental: 07/12/2026. Revisión de gobernanza autorizada por Data. Alcance: NET-09/D3, F2-LIVE, PERSIST-06/07, SharePoint y criterios generales relacionados. No es una autorización de acceso, despliegue ni GO productivo; no modifica controles técnicos. No se reescriben checkpoints históricos ni se intervienen ramas de otros responsables.

## Interpretación

- **H — Histórica/sustituida:** no repetir el bloqueo por el mismo hecho o fase cuando exista evidencia posterior aplicable. No equivale a autorización futura.
- **D — Delimitar:** el control subsiste para la operación concreta, no para desarrollo independiente. La simplificación es de procedimiento; no levanta un control.
- **V — Vigente:** conservar el control material, de integridad, autorización o regla de negocio.
- **P — Pendiente:** evidencia insuficiente; confirmar únicamente antes de la operación dependiente.

Las instrucciones generales de AGENTS.md y DEVELOPMENT_RULES.md se aplican una vez incorporadas a la rama del agente. No prevalecen sobre una restricción específica vigente, protección de plataforma o autorización caducada. No inferir vigencia de una autorización por un PASS, READY o por el mero paso del tiempo.

## Matriz de vigencia

| ID | Restricción / condición | Clase | Interpretación y siguiente acción |
| --- | --- | --- | --- |
| R01 | D3.2B/D3.2B.2: no push del candidato local del 30/11 | H | La rama candidata existe remotamente con SHA 19b3022 y CI posterior. Conservar el veto sobre el origin local protegido; no repetir la comprobación de inexistencia de aquella rama. Nuevos pushes: verificar destino, triggers y alcance, sin autorizar por inferencia otros proyectos. [S1, S2, S3] |
| R02 | D3.2B: CI remoto pendiente | H | Run 47860487033 SUCCESS del SHA 19b3022. Cierra la ausencia de CI para ese SHA, no la aceptación integral alojada. Repetir según cambios y checks aplicables. [S3, S4] |
| R03 | Pausa de Data del 30/11 | H | Venció al terminar la fecha acordada. No asumir congelación ni exclusividad actual; preservar trabajo concurrente. [S5] |
| R04 | Prohibición de publicación en la intervención D3.2B | H | Se registró publicación preoperativa F2-LIVE.37 de otro corte, con CI del SHA cb769917 confirmado. La prohibición de esa intervención no es una prohibición general de desarrollo. No extender autorización a 40A, Netlify u operación productiva. [S1, S6, S7] |
| R05 | P06: piloto productivo y entregas RO/RW separadas | H | TI sustituyó la secuencia el 25/11 por aceptación integral y salida general para usuarios autorizados. No repetir ventanas de autenticación o certificaciones anteriores sin cambio relevante. Conservar resultados, autenticación, permisos, integridad, reversión y protección T1. [S8, S9] |
| R06 | Estado 26/11: réplica comercial no instalada | H | La auditoría administrativa anterior del 07/12 confirmó tablas persist07_sales y RPC existentes. Estado histórico, no instrucción para reinstalar. Confirmar inventario e historial exactos antes de DDL; no se certifica worker ni contenido. Actualización global reservada a GOV-SIMPLIFY-04. [S10, S11; A1] |
| R07 | Solicitar aprobación para cada paso de desarrollo o repetir pruebas/backup previos | D | Usar niveles AGENTS.md y pruebas según impacto. Reutilizar evidencia aplicable; nueva autorización cuando cambie el perímetro, expire o surja riesgo material. Backup/restauración vigente según impacto de corte productivo; no extrapolar una excepción histórica de respaldo. [S8, S9] |
| R08 | NO-GO D3.3 y certificaciones exclusivas de Netlify | D | Decisión Data 07/12: Vercel es destino F2; Netlify en pausa. No exigir certificación específica Netlify para Vercel; conservar comprobaciones equivalentes de Auth, privacidad, rutas, CSP, servicios y recuperación. NO-GO productivo integral permanece. [S1, S2, S7, S9; estado consolidado fijado en GOV-SIMPLIFY-04] |
| R09 | Grants T1 vencidos | V | La auditoría anterior del 07/12 contó 22 concesiones y cero vigentes; no reactivar las vencidas masivamente. Renovación selectiva de las siete comunicadas para evaluación solo con identidad, IDs, vigencia y autorización acreditados. No se verificaron individualmente aquí. [S6; A1] |
| R10 | Ventas: candidatos por fecha, detalle individual por ID | P | La comprobación frontend posterior no acredita selectividad antes de devolver el detalle ni cobertura completa. Data/funcional deben definir el perímetro y validar autorización server-side; se puede avanzar con fixtures y contrato. [S6, S7] |
| R11 | Stock global excluido del recorrido de evaluación | P | El reporte global no acredita stock histórico ni disponibilidad física del 01/12. Ratificar lectura global por alcance y semántica; etiquetar fecha/frescura y no generar movimientos reales con datos no acreditados. [S6, S7] |
| R12 | P06 read/write/evidence y worker P07 OFF | V | Auditoría anterior del 07/12 confirmó cuatro controles SQL desactivados. No levantar gates para desbloquear desarrollo. P06 Edge HARD OFF es parte de la transición RPC; revisar contrato alternativo y plan específico. Activación productiva exige evidencia y autorización aplicable. [S8, S9; A1] |
| R13 | Persistencia transaccional y autorización de operaciones reales | V | Reutilizar P06/P07 donde proceda, comparar DTO/RPC y brechas; probar atomicidad, recarga, concurrencia, idempotencia, estados pesados, denegaciones y aislamiento T1. No usar estado en memoria como fuente real ni habilitar escrituras por similitud de funciones. [S7, S9, S12] |
| R14 | SP-12 NO-GO / remote_scope_verification_pending / Graph 400 | P | El handoff de SharePoint conserva bloqueo para ese piloto e identidad concreta; no hay evidencia suficiente para cerrarlo en esta auditoría. No extrapolarlo a todas las lecturas P07 o desarrollo offline. Verificar grant efectivo, identidad y vigencia antes del flujo afectado; no repetir GET sin alcance. [S13] |
| R15 | Separación SYNTHETIC_QA/PRODUCTIVE, RLS, mínimo privilegio, protección de secretos e historial de migraciones | V | Mantener: no permisos globales, service role en cliente, exposición raw/cursores, edición/reaplicación de migraciones instaladas ni mezcla de datos. No inferir stock ni convertir rutas T1 en reparto T2. [S5, S9, S10, S12] |
| R16 | R2, hardware y mejoras cosméticas como dependencia de entrega | D | R2 en backlog; hardware/SharePoint solo bloquean flujos que los requieren; mejoras cosméticas y sincronización completa no bloquean evaluación preoperativa. Evidencias reales obligatorias no pueden sustituirse por simuladas. [S7, S9] |
| R17 | Reversión automática al SHA 4b32538 | V | No usarlo como rollback automático por defecto de alcance conocido. Seleccionar versión acreditada y autorizada con verificación posterior. [S6, S7] |
| R18 | GO productivo integral y aceptación funcional | V | Mantener una aceptación integral del alcance real, no un gate por cada incremento. Diferenciar aprobación funcional y ejecución técnica; CI sintético y publicación preoperativa no certifican operaciones reales. [S7, S9, S12] |

Resultado: 6 históricas/sustituidas, 3 a delimitar, 6 vigentes y 3 pendientes (18 filas). Los estados son dictámenes documentales de este corte; no sustituyen la verificación efectiva cuando se ejecute una operación.

## Aplicación práctica

- Desarrollo autónomo: continuar implementación, pruebas sintéticas, diseño de contratos, matriz frontend/RPC, corrección de fallos y documentación en rama sin efectos productivos.
- Evaluación conectada: definir una ventana y alcance para compras/ventas/stock; renovar solo las concesiones aprobadas y validar selectividad y semántica. No repetir confirmaciones dentro de la autorización vigente.
- Operación productiva: conservar gates cerrados hasta decisión y evidencia aplicables; no omitir RLS, integridad, recuperación ni aceptación.
- GOV-SIMPLIFY-04: conciliar estado global y handoffs con catálogo, historial de migraciones, CI y despliegues verificables. GOV-SIMPLIFY-05: comunicar y propagar los cambios documentales a ramas activas de forma coordinada. GOV-SIMPLIFY-04 queda registrado en [estado F2 consolidado](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/bce764157aa2c7373e4159a0162028177d3d20d5/docs/PROJECT_STATUS.md); comunicación y propagación se documentan en [GOV-SIMPLIFY-05](GOV_ADOPTION_20261207.md).

## Referencias fijadas al corte

S1. [D3.2B checkpoint](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/f2/NET09_D3_2B_CHECKPOINT_20261130.md).
S2. [D3.2B.2 auditoría de triggers](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/f2/NET09_D32B2_AUDITORIA_TRIGGERS_20261130.md).
S3. [Candidato actual](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/commit/19b3022835cf119e4a0ac691c496f11d37e20461); [CI 47860487033](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/47860487033), SUCCESS verificado por API el 07/12.
S4. [Handoff](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/HANDOFF.md).
S5. [D3.1 decisiones](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/f2/NET09_D3_1_DECISIONES_20261130.md).
S6. [F2-LIVE.37](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/F2_LIVE_37_CONTINUIDAD.md); [CI 47726134652](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/47726134652), SUCCESS verificado por API el 07/12. Despliegue informado por operador, no verificado directamente aquí.
S7. [F2-LIVE.40A](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/F2_LIVE_40A_CHECKPOINT.md).
S8. [Checklist P06 y transición](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/persist06/PERSIST06_CLOUD_RO_ACTIVATION_CHECKLIST.md).
S9. [PERSIST-07 salida productiva T2](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/f2/PERSIST07_SALIDA_PRODUCTIVA_T2.md).
S10. [Roadmap](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/ROADMAP.md) y [estado 26/11](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/PROJECT_STATUS.md).
S11. [Preflight de réplica en rama Data, 26/11](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/3cd125b64b8a1716e48baf9fd8fcdc94bfade6cf/docs/persist07/PERSIST07_HOSTED_INSTALL_PREFLIGHT.md).
S12. [Aceptación integrada P07](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/persist07/PERSIST07_INTEGRATED_ACCEPTANCE.md).
S13. [Handoff SharePoint](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/handoff/F2_SHAREPOINT.md).
A1. Auditoría administrativa previa del 07/12 comunicada en la conversación de Data: consultas de solo lectura sobre catálogo, concesiones agregadas y controles SQL. No se repitieron en este incremento; no se adjuntan datos, identificadores personales ni salidas sensibles.

Limitaciones: revisión focalizada, no exhaustiva de todos los documentos, ramas, integraciones externas o políticas efectivas. No se inspeccionaron nuevamente Supabase o Vercel, no se confirmó la vigencia individual de permisos, ni se ejecutaron lecturas comerciales, despliegues, pruebas conectadas, DDL o DML. No se certifica el GO productivo. Si hay decisiones posteriores, actualizar esta matriz o marcar el caso superado sin borrar evidencia histórica.

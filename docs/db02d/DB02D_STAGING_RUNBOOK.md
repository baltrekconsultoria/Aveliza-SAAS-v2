# DB-02-D | Runbook de staging aislado, migraciones y reversión

**Fecha:** 2026-11-20. **Estado:** PLAN DE PREPARACIÓN, **NO AUTORIZADO PARA EJECUTAR**.  
**Regla de oro:** ninguna operación de creación, migración, seed, GRANT, deploy o copia de datos en el proyecto operativo hasta firma del responsable TI/Data y gates de negocio pertinentes. No ejecutar los archivos protegidos DB02-A/B/C tal como están: los SQL con fusible son prototipos.

## 1. Diagnóstico verificable del entorno

| Campo | Evidencia observada el 2026-11-20 | Interpretación |
|---|---|---|
| Proyecto de cliente conectado | `tvwjtuotawpamkgtiote`, estado `ACTIVE_HEALTHY`, región `us-west-2` | Es el proyecto **con datos operativos**, no entorno de QA |
| Motor remoto | PostgreSQL **17** (build reportado **17.6.1.147** en detalle del proyecto) | Se puede emular PG17 en CI; diferencias de extensiones y configuraciones requieren validación Supabase |
| Branches Supabase | `list_branches = []` | **No existe** una rama de desarrollo aprobada o creada para T2 |
| Esquemas remotos T2 | Auditorías anteriores: sin `t2` ni `t2_qa` | DB-02-A/B/C **no** fueron aplicados |
| Roles `public.app_role` | `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer` | No crear roles nuevos por decisión funcional |
| Config versionada | `supabase/config.toml`: `db.major_version = 17`; `[api].schemas = ["public","graphql_public"]` | Es configuración de repo/local; **no prueba** settings remotos de Data API |
| QA previa | [DB-02-C SUCCESS](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44803654895) en PostgreSQL 17 descartable | Prueba SQL simulada y seguridad cerrada, **no** RLS/JWT reales |
| GitHub rama actual | `docs/phase2-t2-db02d-staging-readiness-gates` basada en DB02-C | Sin modificación de `development`, `src`, `supabase/migrations` ni Edge Functions |

Los metadatos remotos se consultaron en **solo lectura** mediante la conexión Supabase de Aveliza. No inspeccionar datos personales ni volcar bases de datos de cliente para crear staging.

## 2. Alternativas — elección de diseño, no creación automática

| Alternativa | Uso | Pros | Riesgos / condición |
|---|---|---|---|
| **A. PostgreSQL 17 desechable** (existente en Actions) | SQL y pruebas transaccionales sintéticas | Ya validado, aislado de la nube y sin credenciales cliente | No representa Auth, Data API, RLS real de Supabase, configuración de proyecto y extensiones |
| **B. Proyecto Supabase staging separado**, dedicado solo a QA | **Recomendado** para pruebas E2E de Auth/RLS y migraciones una vez aprobado | Identificador independiente, credenciales separadas, QA sin datos cliente, pruebas de frontend/Edge aisladas | Necesita aprobación de costo, ownership, accesos, límites y secreto/URLs aisladas. No crear ni cobrar sin autorización. |
| **C. Supabase development branch** del proyecto existente | Opción de TI si permite aislamiento y costos aceptables | Flujo de branching propio | No hay branches hoy. Revisar disponibilidad en plan, siembra, permisos, coste y evitar merges automáticos a producción. Desde 2026-11-16 el merge requiere Production Branches read-write; **no usar merge como parte de QA**. |

**Propuesta PT:** B preferida para integración real, A continua para pruebas de algoritmo y C solo si TI aprueba explícitamente costo y aislamiento. Si no existe autorización para proyecto independiente, **permanecer en A**; no improvisar nuevas tablas QA en producción.

## 3. Acta de aprobación antes de crear staging

Solicitar al propietario de TI/Data un registro escrito con:
- Responsable que administrará proyecto de staging, cuenta/organización y facturación, límites presupuestales y cuándo eliminarlo.
- Opción B/C elegida, razón y **identificador de proyecto autorizado**, que debe ser distinto del proyecto cliente si B.
- Ubicación/región, accesos mínimos, autorización para datos **totalmente sintéticos**, política de secreto, retención y borrado.
- Confirmación de que **ninguna variable `VITE_SUPABASE_*` del frontend de producción** ni destino de Hostinger apuntará al staging; URL y keys etiquetadas por entorno.
- Confirmación de que pruebas de SharePoint usarán mocks (sin Graph real) en el primer ensayo; si hay integración posterior, permisos de lectura y criterio de privacidad separados.
- Bloqueo de despliegues/merge automatizados y owner autorizado para operarlos.

Sin estos campos y evidencias, `P07`/`P08` del manifiesto permanecen **OPEN**, y no se inicia proyecto/branch.

## 4. Secuencia de implementación controlada

### S0 — Revisión de herramientas y árbol de migraciones

1. Tomar rama separada a partir de DB-02-D revisado. No fusionar todavía a `development` ni reutilizar scripts QA como migraciones.
2. Verificar `supabase --version`, `supabase --help`, `supabase migration --help`, `supabase db --help` en la máquina de desarrollo antes de emitir instrucciones ejecutables. CLI v3 (2026-11-04) cambió a objetivos **locales por defecto** y confirmación de objetivos hospedados; evitar automatizaciones heredadas v2.
3. Releer `supabase/config.toml` y el historial de `supabase/migrations`. Confirmar que el CLI apunta a la referencia **staging aprobada**, no a `tvwjtuotawpamkgtiote`, antes de cualquier acción mutante.
4. Documentar extensiones, permisos y dependencias reales; no importar seeds existentes ni historias comerciales a staging sin inspección.

### S1 — Crear/seleccionar el staging (únicamente si autorizado)

1. TI crea entorno B o branch C elegido. Registrar `staging_ref` **sin credenciales**.
2. Activar acceso mínimo, cuentas QA ficticias, revocación de privilegios y ausencia de datos sensibles.
3. Configurar secretos **separados y de ámbito staging**, guardados en gestor de secretos y no en GitHub/CI público; dejar `PUBLIC` y `authenticated` sin permisos para tablas T2 de entrada.
4. Verificar a nivel del servidor que ninguna llamada apunta a Cloud productivo; registrar logs/capturas sin datos personales.

### S2 — Construir una migración real nueva (gated, NO ejecutada aquí)

1. Aprobar previamente `P01` granularidad de saldo, `P02/P06` autorización con cuentas actuales, `P03/P04` correcciones y `P05` comercial; no trasladar solo el modelo `producto+unidad` ficticio de QA.
2. Con la CLI instalada y `--help` revisado, **generar un nuevo archivo de migración con la CLI**, y colocar SQL **revisado**, no el SQL experimental con fusible.
3. Separar fases: estructuras inertes y FKs → índices/constraints → RLS cerrada → funciones/contratos de autorización revisados → pruebas y, solo después, exposición mínima de consultas/operaciones aprobadas.
4. Mantener `t2` no expuesto por defecto en Data API. Revisar `GRANT` + RLS por cada objeto; `TO authenticated` por sí solo **no** es autorización; no permitir `SECURITY DEFINER` expuesto por comodidad.
5. Primero Docker/local (si disponible) → staging B/C → revisión de pruebas. **Nunca** ejecutar `db push` hacia la base cliente en S2.

### S3 — Pruebas en staging con datos sintéticos

- Crear actores de QA entre los roles existentes, con cuentas falsas y assignment por carga, evitando emails reales y claves embebidas.
- Probar 401/403/permitido/denegado por cuenta activa, dueño/asignación de carga, `driver` vs Auxiliar y `qa_viewer`, todo **con JWT real de staging**. En DB-02-C `p_actor` es falsificable, por lo que no basta el test anterior.
- Probar que `anon` no puede leer ni escribir saldos y que `authenticated` no ve cargas ajenas. Verificar grants y RLS a la vez.
- Simular movimientos, idempotencia bajo concurrencia, CONTROL sin efecto, saldo incompleto, certificación manual y autorización separada, corrección con motivo y segunda aprobación.
- Simular SharePoint con objetos ficticios: ID Graph string, `Title` duplicado/huérfano, seis cantidades y pedidos confirmados pero sin salida automática. Sin acceso Graph real.
- Prueba de estrés controlada/repetición por CI, reconciliación de historial y vistas; evidenciar cero filas de saldo negativo y cero duplicación entre cargas.
- Prohibido capturar pesadas físicas reales hasta HW04/HW05.

### S4 — Revisión y GO/NO-GO

Requiere **evidencia de CI, QA staging, matriz de acceso, permisos revocados, reconciliación de stock, revisión de TI/Data, funcional y seguridad**, e identificación del responsable de desplegar. Si un gate P01–P11 o P13 está abierto o `approval` es null: **NO-GO**. `P12` aplica a activar pesaje físico real, no a redactar SQL.

## 5. Reversión — no confundir con eliminar historial

| Momento | Estrategia | Precaución |
|---|---|---|
| Antes de cualquier DDL (estado actual) | Revertir solo rama/PR documental | No hay rollback de base necesario |
| Tras crear staging vacío | Detener jobs y acceso, eliminar staging tras autorización del owner y retención aprobada | Nunca eliminar proyecto del cliente por semejanza de nombre |
| Estructuras staging aún **sin datos** | Revertir migración de staging tras revisar dependencias / crear nueva migración compensatoria | No usar `DROP` a ciegas ni editar historial de migraciones desplegadas |
| Staging ya contiene movimientos ficticios | Deshabilitar capacidad de escritura; preservar evidencia de prueba; practicar restauración de **staging aislado** y comparar recuentos | Distinguir rollback tecnológico de corrección de negocio |
| Futuro rollout productivo | Plan **expand/contract**, feature flag off + revocación de exposición/GRANT si seguro + arreglo hacia adelante; restauración solo con runbook y ventana aprobada | Restaurar una base compartida completa puede perder operaciones T1; nunca hacer rollback destructivo de histórico T2 |
| Error de inventario operativamente real | Proceso de corrección/anulación auditada con autorización según clase y descendientes | No «revertir» inventario con `DELETE` ni fingir traslado físico |

**Backup/PITR:** comprobar las opciones del plan y practicar restauración en entorno **no productivo**. No afirmar backups o PITR habilitados sin evidencia contractual. Para base con otras operaciones, no prometer rollback de un único esquema restaurando toda la base.

## 6. Protección explícita de la cadena de despliegue

- Sin `supabase/migrations` nuevo en DB-02-D, sin cambios en `src`, `supabase/functions`, `supabase/config.toml` o workflows de despliegue actual.
- GitHub CI DB-02-D será **solo lint estático**, sin secrets Supabase, sin contenedores de base, sin SQL ejecutable.
- No permitir que CI de esta rama consulte los proyectos ni ejecute `CREATE`/`ALTER` de base.
- Conservar gates HW04/HW05 y offline backlog separados.
- Al cerrar una decisión, registrar: ID, respuesta textual, owner que aprobó, fecha y vínculo a la evidencia (no introducir texto de decisión simplemente por inferencia de un desarrollador).

## 7. Fuentes vigentes

- [Supabase — CLI v3 local por defecto (2026-11-04)](https://supabase.com/changelog/supabase-cli-v3)
- [Supabase — merges exigen permisos Production Branches read-write (2026-11-16)](https://supabase.com/changelog/branch-merge-requires-production-write)
- [Supabase — Working with branches](https://supabase.com/docs/guides/deployment/branching/working-with-branches)
- [Supabase — Securing your API](https://supabase.com/docs/guides/api/securing-your-api)
- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Base de decisiones](DB02D_CONTRACT_CLOSURE.md) y [gates de liberación](DB02D_RELEASE_GATES.md)

**Resultado:** staging **diseñado como plan**, no creado, presupuestado ni habilitado; sin datos reales ni credenciales comprometidas.

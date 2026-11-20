# DB-02-E | Validación funcional corta — P01, P02 y P06

> **P01 — UNIDAD RESPONDIDA (2026-11-20):** Aclaración explícita [DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md](DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md): los saldos se controlan por **producto en jabas y aves**. La pregunta sobre qué representaba «cantidad» ya **no está abierta**; continúan catálogo de condiciones comerciales, kg/merma, captura digital de vacío y mapeo RLS de cuentas. SQL de QA separado no es migración real.


> **RESPUESTAS RECIBIDAS (2026-11-20):** [DB02E_CLIENT_ANSWERS_20261120.md](DB02E_CLIENT_ANSWERS_20261120.md) confirma **jabas y cantidades por producto**, separación por **condición/procedencia relevante a disponibilidad comercial**, registro de transferencias por **Auxiliar o Chofer autorizado** y **Administrador existente asigna permisos sin roles nuevos**. Las preguntas de esta guía son históricas: quedan por definir unidad de «cantidades», estados comerciales mínimos, registrador digital del vacío y autorización técnica segura. **P01/P02/P06 siguen OPEN para migración**.


**Fecha:** 2026-11-20 (Perú).  
**Estado:** **PROPUESTA DE VALIDACIÓN / PREGUNTAS ABIERTAS**, no equivale a aprobación ni a implementación.  
**Alcance:** saldos por producto/cantidad/condición, responsables de transferencia y aprobación, autorización mediante los cinco roles existentes. **No** P03/P04/P05 ni creación de staging.  
**Reglas de referencia:** [DB-02-D contrato](../db02d/DB02D_CONTRACT_CLOSURE.md), [DB-01.4-B saldos/roles](../WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md), [DB-01.4-C vacío manual](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md), [DB-01.3 traspaso T2→T2](../WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md).

## 1. Ya confirmado, NO volver a consultar

- Un `id_carga` nuevo por salida; C-001 puede seguir sin liquidar cuando sale C-002 si retornó, todo el remanente se trasladó/registró a un solo destino Fijo **o** C-002 sin doble existencia, y Auxiliar aprobó la segunda salida.
- T2 C-001→C-002 directo **solo registra cantidades, sin pesada obligatoria**; descarga real en sede/Fijo **sí lleva pesada**; recolocaciones desde móvil del chofer por cantidades.
- El propio cliente **certifica físicamente el camión vacío**. Ese hecho NO implica contabilidad cero por sí mismo ni sustituye autorización del Auxiliar.
- Solo los roles actuales `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`; **no crear roles nuevos**. Offline en backlog. CONTROL no modifica stock, merma, liquidación ni salida.
- El grano ficticio `ubicación+producto+unidad` de DB02-B/C **NO es** la definición productiva de saldo.

## 2. Cuatro respuestas cortas para cerrar lo fundamental

### P01-A | ¿Qué cantidades deben cuadrar para que una carga quede sin saldo?

**Pregunta:** al devolver o pasar mercadería, ¿el saldo se controla por **cada producto** utilizando (A) **jabas**, (B) **jabas y aves**, o (C) **depende del producto/operación**, indicando cuál requiere qué unidades?

**No asumir** que kg medidos antes se convierten en una nueva pesada al transferir; si kg se usa como control contable adicional, debe ratificarse su papel y fuente (pesado vs histórico vs estimado).

**Ejemplo de prueba:** C-001 retorna con producto P=20 jabas y producto Q=5 jabas. Transferir únicamente P **no** equivale a saldo completo; el cliente verifica físicamente el vacío y el registro debe explicar también Q.

### P01-B | ¿Se separa el saldo cuando cambia condición o procedencia?

**Pregunta:** si el mismo producto llega **de dos condiciones/calidades o procedencias distintas** (venta original vs devolución, o clasificación distinta), ¿lo controlamos como líneas separadas hasta transferir/recolocar, o podemos unificarlo por producto?

**Propuesta técnica prudente, no aprobada:** no compensar sobrante de condición/procedencia A con déficit de B; preservar procedencia conocida y declarar mezcla explícita cuando no pueda individualizarse. Si negocio autoriza unificar, se necesita evento trazable de mezcla/reclasificación.

**Prueba:** P=10 jabas aptas y P=5 jabas devueltas con condición diferente. Si solo se transfieren las primeras 10, ¿quedan pendientes las 5 aunque sean el mismo producto?

### P02 | ¿Quién registra el movimiento y la certificación manual?

**Preguntas concretas:**
- C-001→C-002: ¿el **Auxiliar**, el **chofer** u **otro responsable** registra las cantidades transferidas? No confundir `registrar` con `autorizar salida`.
- El cliente confirma físicamente «camión vacío»: ¿quién deja **constancia en Aveliza** de esa confirmación (Auxiliar, chofer u otro)? La persona que certifica físicamente podría no tener cuenta.
- La **aprobación de salida** continúa a cargo del Auxiliar según regla ya confirmada. Indicar si quien registra y quien autoriza puede ser la misma persona; no introducir separación obligatoria sin aprobación.

**Prueba:** un chofer intenta aprobar salida solo por haber registrado un traslado: **bloquear** salvo que ese usuario haya sido habilitado explícitamente para actuar como Auxiliar; no inferirlo de su rol `driver`.

### P06 | ¿Cómo conceder permisos sin ampliar `app_role`?

**Propuesta técnica a validar:** mantener los cinco roles existentes y administrar un **permiso por acción y alcance** (p. ej., `transfer.record`, `truck_empty.record`, `departure.approve`) asignado por TI/Administrador a **cuentas individuales existentes**. Los permisos operativos incluyen restricción por `id_carga` cuando corresponda, vigencia, revocación y auditoría. No se crea un sexto rol y nadie recibe permiso solo por tener `administrator` o `driver`.

**Pregunta:** ¿se aprueba ese esquema de **cuentas individuales autorizadas** en lugar de dar la autorización automáticamente a **todos** los administradores/choferes? **SÍ/NO/AJUSTE**. Si se elige SÍ, TI asignará identidades concretas **fuera de este documento y sin publicar correos/UUID aquí**.

**Importante:** implementar identidad requiere `auth.uid()` validado en servidor, `profiles.is_active`, acción autorizada y relación con carga; no aceptar `actor_id`, `role`, `user_metadata` o `load_id` sin verificar. Las funciones QA `p_actor` siguen en ambiente aislado sin grants: no son una API productiva.

## 3. Matriz de decisión — llenar solo con respuestas explícitas

| Ref | Estado ahora | Evidencia pendiente |
|---|---|---|
| **P01-A** dimensiones de cantidades | **PENDIENTE** | Selección A/B/C y ejemplo real por producto |
| **P01-B** condición/procedencia | **PENDIENTE** | Separar vs unificar; criterio de mezcla |
| **P02** registrar traslado y certificado | **PENDIENTE** | Cargo funcional de cada acción y relación con Auxiliar |
| **P06** autorización por cuenta/acción/carga | **PENDIENTE** | Sí/no/ajuste, aprobación TI, fuente autorizada de permisos |

**Gate P01/P02/P06 permanece ABIERTO** en [readiness-gates.json](../../tools/db02d/readiness-gates.json); no modificar estado hasta recibir respuestas y evidencias concretas. No enviar a base real ni marcar firmado por el solo hecho de redactar preguntas.

## 4. Evaluación y pruebas a definir tras validación

| Caso | Qué se considera aprobado solo después de responder |
|---|---|
| V-01 | Origen queda sin saldo por todas las dimensiones realmente acordadas, sin compensar productos incompatibles |
| V-02 | T2→T2 directo usa cantidades, no crea kg medidos ni pesada nueva |
| V-03 | Retorno físico certificado + conciliación de saldo + autorización Auxiliar son **tres evidencias separadas** |
| V-04 | Actor inactivo, ajeno a carga, chofer sin facultad o `qa_viewer` no puede transferir/aprobar |
| V-05 | Cuentas habilitadas por acción/carga acceden solamente a su alcance; revocar permiso impide operación nueva |
| V-06 | Los eventos de CONTROL y errores sin reconciliar no convierten saldo en cero ni permiten salida |

**Solo después:** actualizar registro de decisiones y gate IDs con fecha/responsable/evidencia; diseñar relaciones de stock/RLS definitivas; preparar migraciones para staging **solo si TI aprueba entorno**. No cambiar SQL QA de DB02-A/B/C ni tocar `development`, Supabase, hardware o Hostinger en esta validación.

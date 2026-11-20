# DB-02-E | Respuestas funcionales: P01, P02 y P06 — 20/11/2026

> **CONFIRMACIÓN POSTERIOR — 2026-11-20:** El interlocutor aclaró explícitamente que «cantidades» significa **cantidad de aves por producto**; por tanto el saldo controla **jabas y aves**, sin inferir conversiones kg. Ver [DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md](DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md). Las frases históricas de esta página que señalan unidad pendiente son **supersedidas solo en ese punto**. Siguen abiertos catálogo comercial de condición, papel de kg y detalles de permisos. No hay nuevo DDL productivo.


**Estado:** **DECISIONES PARCIALES CONFIRMADAS / GATES P01, P02 Y P06 AÚN ABIERTOS** hasta resolver los detalles expresamente indicados.  
**Origen:** respuestas del interlocutor del proyecto recibidas en conversación, registradas sin atribuir autorizaciones o implementaciones adicionales.  
**Documento base:** [DB02E_P01_P02_P06_VALIDATION.md](DB02E_P01_P02_P06_VALIDATION.md).

## 1. Respuestas y alcance respaldado

| Ref | Respuesta recibida | Lo que se confirma | No se debe inferir |
|---|---|---|---|
| P01-A | «Debe controlarse mediante las jabas y cantidades» | El saldo se controla **por producto**, con **cantidad de jabas** y una **cantidad asociada** registrada explícitamente. No basta con peso ni un total global de jabas. | No se afirmó de forma inequívoca que la segunda cantidad sea **aves** en todos los productos ni que los kg constituyan otro saldo transaccional. No definir de momento columnas finales, conversiones o fórmulas de mortandad. |
| P01-B | «debemos saber de dónde viene cada una … manténlas separadas … va a afectarse por la disponibilidad comercial» | El mismo producto mantiene **registros/saldos separados cuando condición o procedencia afectan disponibilidad comercial**. Las devoluciones deben conservar su procedencia conocida. Se desea **simplicidad operacional**, no una genealogía excesiva. | No declarar por defecto toda devolución «no vendible»; el estado de disponibilidad es regla concreta aún por especificar. No registrar trazabilidad por ave/java individual sin necesidad validada. |
| P02 | «sería el auxiliar o el chofer» | **Auxiliar o chofer** pueden ser responsables de **registrar** operaciones T2, en particular cantidades transferidas, sujeto a la asignación de permisos. | **Registrar** no implica **autorizar salida**; la autorización funcional sigue correspondiendo al **Auxiliar**. La forma exacta de registrar la constancia de vacío físico verificada por el cliente continúa por definir. |
| P06 | «hay un administrador para asignar los permisos y roles»; «No quiero crear nuevos roles» | El **Administrador existente** gestiona la asignación de autorizaciones a cuentas actuales; **no se agregan nuevos valores** a `public.app_role`. | No significa que todo `administrator`, `driver` o `authenticated` obtenga automáticamente derechos T2. Tabla, RLS, aprobación de cambios de permisos, vigencia y alcance por carga son **propuestas técnicas** pendientes de revisión TI. |

### 1.1 Regla de negocio combinada

- Una **misma carga** puede tener líneas del **mismo producto** diferenciadas por condición/procedencia cuando afecta el uso comercial. Debe verse disponibilidad comercial diferenciada; no fusionar existencias incompatibles por sumar jabas.
- Ejemplo ilustrativo: P cuenta con **10 jabas en condición comercial A** y **5 jabas retornadas en condición B**. Deben quedar identificables como saldos distintos para que una operación de P=10 no consuma las 5 restantes. No presuponer que B sea vendible o no: la clasificación de condición aprobada decidirá.
- La cantidad se controla por producto, jabas y cantidad asociada. **Las unidades de la cantidad asociada todavía no están explicitadas.** Evitar sumar `cantidad` de aves con jabas o peso.
- La certificación **física** de camión vacío la hace el **cliente**, confirmado previamente. La certificación no sustituye registro de transferencias y saldo reconciliado. Si el Auxiliar o chofer introduce la constancia digital, ese permiso debe asignarse expresamente en el diseño.
- El traslado directo C-001→C-002 sigue siendo **cantidades registradas sin nueva pesada**; descarga en sede/Fijo **sí requiere pesaje**; remanente final a un solo destino. CONTROL no afecta existencias.

## 2. Diseño mínimo propuesto, SIN aprobar SQL

Representación candidata para una línea de saldo:
```text
ubicacion/carga | producto | jabas | cantidad + unidad | condicion_comercial
                | procedencia (origen conocido / retorno / mixto identificado)
                | estado_confirmacion | movimiento_origen
```

- **Propuesta técnica (PT):** si varias procedencias presentan la **misma condición comercial**, mostrar totales agrupados al usuario, preservando líneas o referencias de origen auditables. Esto reduce complejidad visual sin destruir trazabilidad.
- **PT:** `disponible_para_venta` se calcula/autoriza según condición comercial aprobada; **no** basta comparar jabas o marcar todo lo devuelto indisponible.
- **PT:** kg medidos permanecen como **evidencia de balanza real** con procedencia; el papel de kg en saldo/conciliación/merma queda **abierto**.
- **PT:** validación de cero registrado debe revisar **todos los productos y sus condiciones**, tanto jabas como cantidad acordada, sin compensar faltantes de productos incompatibles. La confirmación humana del camión vacío es un hecho independiente.

**Estos nombres y el algoritmo no están aprobados para una migración real.** La granularidad QA `ubicacion+producto+unidad` DB02-B/C era deliberadamente reducida y deberá adaptarse cuando quede fijada la unidad de `cantidad`.

## 3. Facultades funcionales y propuesta de permisos

| Acción | Quién puede hacerlo funcionalmente | Restricción |
|---|---|---|
| Registrar cantidades de transferencia T2→T2 | **Auxiliar o Chofer**, habilitado por Administrador | Que tenga permiso vigente sobre operación/carga; aún no implementado |
| Registrar cantidades de devolución/recolocación móvil | **Chofer** confirmado previamente; el Auxiliar como registrador adicional no se extrapola a interfaz móvil sin validación | Conexión requerida; offline backlog |
| Registrar constancia digital del «camión vacío» físico | **Por confirmar procedimiento**; candidato Auxiliar o Chofer habilitado | **Quien verifica físicamente es el cliente**; no mezclar verificador, registrador ni autorización de salida |
| Autorizar salida C-002 | **Auxiliar** confirmado | No la puede aprobar automáticamente cualquier chofer por registrar transferencia |
| Configurar permisos y roles existentes | **Administrador** | No crear más roles; el Administrador **gestiona** la asignación, no necesariamente ejecuta todas las operaciones |
| Aprobar correcciones con descendientes | Según contratos F2, Supervisor/nivel superior, mapeo real pendiente | No declarar que Auxiliar o Administrador bastan por defecto |
| CONTROL y liquidación | Responsables aún no acordados | Sin permisos productivos hasta definición |

**P06—PT para revisión de seguridad:** asignar facultad individual `accion + usuario + alcance` (por ejemplo, `transfer.record`, `departure.approve`, `empty.record`; por carga o ámbito apropiado), a través de un flujo de Administración ya existente o ampliado; registrar quién concede/revoca, cuándo y motivo. La **cuenta real** autenticada debe resolverse en servidor con `auth.uid()` y `profiles.is_active`; `user_metadata`, `actor_id` del navegador o `TO authenticated` sin predicado **no acreditan autoridad**.

Esta estructura es una **propuesta técnica respaldada por la decisión del Administrador como gestor**, NO evidencia de que exista actualmente la pantalla, tabla de facultades o políticas RLS T2.

## 4. Puntos mínimos que faltan (sin reabrir acuerdos)

1. **P01 unidad:** «cantidades» ¿significa **cantidad de aves** por producto, o puede ser otra unidad según el producto? Indicar un ejemplo.
2. **P01 disponibilidad:** ¿cuáles son las condiciones comerciales mínimas (por ejemplo apto/revisión/no disponible) y cuándo una devolución cambia a disponible? No asumir valores inventados.
3. **P02 constancia digital:** ¿el Auxiliar o el chofer registra en la aplicación la certificación de vacío que realiza el cliente? Puede autorizarse cualquiera, pero hay que definir el flujo.
4. **P06 técnico:** confirmar con TI cómo y dónde se gestionan permisos de acción y alcance usando usuarios/roles existentes; identificar responsables reales **sin publicar IDs personales en GitHub**. Ejemplo de permisos y revocación requiere pruebas en staging aislado antes de activar.
5. **P01 física/comercial:** decidir si kg es exclusivamente evidencia de pesaje o una dimensión de saldo que se reconcilia, y qué diferencia de peso no altera cantidades.

## 5. Estado de gates y consecuencias

| Gate | Decisiones parciales confirmadas | Sigue abierto por |
|---|---|---|
| **P01** | Jabas + cantidad asociada por producto; separar por condición y procedencia relevante; condición afecta disponibilidad | Unidad de `cantidad`, catálogo mínimo de condición, papel de kg y conciliación sin mezclas |
| **P02** | Registrar transferencias: Auxiliar **o** Chofer con facultad asignada; cliente verifica físicamente vacío; Auxiliar aprueba salida | Procedimiento y cuenta que registra certificación digital, responsables de otras operaciones |
| **P06** | Administrador gestiona permisos y roles existentes; no nuevos valores de rol | Fuente real de facultades por usuario/acción/carga, revocación, server checks y RLS probados |

Se deben mantener **P01/P02/P06 = OPEN** en [`readiness-gates.json`](../../tools/db02d/readiness-gates.json), incorporando estas **subdecisiones** con la fuente, para impedir una migración insegura. Staging y DB02-A/B/C siguen sin modificaciones. No se modifica `development`, Supabase, SharePoint, Hostinger, HW ni frontend.

## 6. Escenarios para la siguiente prueba sintética

| ID | Caso | Resultado esperado |
|---|---|---|
| E-01 | Producto P 10 jabas condición A, 5 jabas condición B | Dos saldos separados; no restar B al consumir A |
| E-02 | C-001 retorna P 10 y Q 5 y solo transfiere P | No declarar saldo completo ni habilitar salida |
| E-03 | C-001 recibe una transferencia de cantidades sin lectura nueva | Movimiento con cantidad y unidad, **no** nueva pesada |
| E-04 | Chofer autorizado por administrador registra traspaso de su carga | Permitido por permiso específico; no obtiene permiso de autorizar salida automáticamente |
| E-05 | Chofer sin permiso intenta aprobar salida | Rechazo; Auxiliar facultado sí puede aprobar con gates |
| E-06 | Administrador revoca permiso de registro, usuario intenta nueva transferencia | Rechazo desde el servidor; test futuro en staging |
| E-07 | Certificado físico del cliente sin conciliación completa | No habilitar segunda salida por «cero» automático |

**Resultado:** decisiones funcionales específicas avanzadas, **sin** cerrar por completo gates de migración. No hay cambios de código ni datos reales.

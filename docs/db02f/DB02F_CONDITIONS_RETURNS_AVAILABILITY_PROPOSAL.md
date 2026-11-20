# DB-02-F — Condiciones comerciales y devoluciones: contrato mínimo propuesto

> **HABILITACIÓN DIRECTA CONFIRMADA (2026-11-20):** [Auxiliar y Administrador deciden según su evaluación](DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md), **sin etapa de inspección/control independiente ni segundo aprobador**. El acto se registra con trazabilidad simple propuesta; no confundirlo con una pesada o movimiento de stock. Códigos de condición y responsables de restricción siguen pendientes.

> **RESPONSABLE FUNCIONAL CONFIRMADO (2026-11-20):** [Auxiliar o Administrador pueden revisar y habilitar devoluciones](DB02F_RETURN_REVIEW_AUTHORITIES_CONFIRMED_20261120.md). Esto responde la **pregunta 3** de la sección 5 (que queda como histórico). «Auxiliar» no es un nuevo `app_role`: se mapeará a una cuenta actual con facultad controlada. La decisión no identifica responsables de **restricción** ni autoriza desplegar permisos. Las pruebas QA verifican ambas capacidades con grants ficticios.

> **DECISIÓN FUNCIONAL CONFIRMADA (2026-11-20):** [Toda devolución inicia «Pendiente de revisión»](DB02F_RETURN_PENDING_REVIEW_CONFIRMED_20261120.md), sin venta automática. La distinción «se espera revisión explícita para volver a vender» deja de ser mera propuesta para **devoluciones**; el catálogo real de condiciones, el responsable autorizado para liberarla y el tratamiento de stock inicial siguen pendientes. La pregunta n.º 2 en la sección 5 queda respondida; se conserva abajo como histórico.

> **Verificación QA aislada (2026-11-20):** [GitHub Actions #44823125175](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44823125175) terminó **SUCCESS**: pruebas sintéticas de devoluciones pendientes, revisión de disponibilidad, permisos por carga, invariancia de jabas/aves, versión/idempotencia y protección del alcance documental. Sin Supabase real, SQL, migraciones ni frontend.

**Fecha:** 2026-11-20 (Perú).  
**Estado:** **DISEÑO FUNCIONAL PROPUESTO + PRUEBAS SINTÉTICAS**, NO decisión final del cliente, NO migración.  
**Fuentes ya confirmadas:** [DB-02-E — jabas y aves por producto](../db02e/DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md); [DB-02-E — respuestas sobre condición/procedencia y roles](../db02e/DB02E_CLIENT_ANSWERS_20261120.md); [DB-01.4-B saldos](../WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md); [DB-01.3 devoluciones](../WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md); [DB-02-D gates](../db02d/DB02D_RELEASE_GATES.md).

## 1. Reglas comprobadas vs. propuestas

| Tema | Confirmado por negocio | Propuesta limitada de DB-02-F, NO aprobada |
|---|---|---|
| Cantidades | Por producto se controlan **jabas y aves**, separadas | Enteros no negativos en escenario de QA, sin conversiones a kg |
| Condición/procedencia | Conservar separadas cuando impacten disponibilidad para venta, sin complicar operación | Guardar condición y referencia de procedencia de línea; mostrar agrupados únicamente totales compatibles |
| Devoluciones | Existencia devuelta con origen; puede recolocarse por cantidades desde celular | **Hasta revisión explícita, no ofrecer una devolución como disponible para una nueva venta**. Es una política conservadora, por validar |
| Disponibilidad | La condición afecta comercialización | Atributo separado de la condición que no modifica la existencia física |
| Autorización | Administrador gestiona permisos con los roles actuales; Auxiliar o Chofer registra cantidades si habilitado; Auxiliar autoriza salida | Nueva facultad técnica por **actor+acción+carga**, sin crear roles ni conceder derecho universal a administrador/chofer |
| CONTROL y peso | CONTROL es auditoría sin stock; T2→T2 directo no pesa nuevamente | Revisión de condición NO crea pesada, merma ni movimiento físico |
| Camión vacío | Cliente certifica físicamente; Auxiliar autoriza próxima salida | Disponibilidad comercial no implica camión vacío ni aprobación de partida |

## 2. Modelo de datos conceptual — sencillo para el usuario

**Dos dimensiones distintas** en cada línea de existencias:

1. **Condición física/comercial:** etiqueta que la operación reconoce en el producto, **con catálogo real por definir**. No inventar `apto`, `cuarentena`, `mortandad` o cualquier código real hasta validación.
2. **Decisión de disponibilidad:** ¿la partida está disponible para venta, retenida o pendiente de revisión? Tres estados **candidatos exclusivamente QA**:

| Código QA (propuesto) | Interfaz sugerida | Efecto sobre inventario físico | ¿Disponible para vender? |
|---|---|---|---|
| `PENDING_REVIEW` | Pendiente de revisión | No altera jabas ni aves | No, hasta decisión |
| `AVAILABLE` | Disponible | No altera jabas ni aves | Sí, pero ventas, reserva y permisos efectivos aún no implementados |
| `RESTRICTED` | Restringido | No altera jabas ni aves | No |

Estos no son tres estados legales/sanitarios ni un catálogo confirmado. **No confundir una devolución con `RESTRICTED` automáticamente**. La propuesta falla cerrado: devolución nueva → `PENDING_REVIEW`, hasta que una persona con facultad concedida registre la decisión. Para stock inicial, el prototipo también comienza en pendiente, evitando asumir que toda carga nueva está lista para venta; el negocio debe indicar cuándo entra disponible originalmente.

**Mínimo de una línea, solo conceptual:**

```text
id_línea | id_carga/ubicación | producto
        | jabas, aves (separados)
        | condición (catálogo PV)
        | procedencia (origen, devolución o agrupación conocida)
        | decisión_de_disponibilidad
        | versión, actor_que_revisó, motivo, fecha
```

La revisión de condición **no cambia producto, procedencia ni cantidad**. Un cambio físico de cantidad es un movimiento distinto y debe pasar por DB02-E (doble magnitud y auditoría), no por la función de disponibilidad.

### Vista de saldo propuesta, sin doble conteo

```text
EXISTENCIA FÍSICA = disponible + pendiente_de_revisión + restringido
para cada (carga/ubicación, producto, condición, procedencia)
```

Cada sumando tiene **dos medidas**: jabas y aves. Un producto P con 10 jabas / 180 aves `AVAILABLE` y 5 jabas / 80 aves `PENDING_REVIEW` presenta existencia total 15 / 260, pero disponibilidad comercial solo 10 / 180. Es un **ejemplo inventado**; no constituye cantidad real de Aveliza.

Un saldo comercial cero no prueba un saldo físico cero; una carga con 5 jabas pendientes sigue teniendo producto físico aunque no sea vendible, por lo que la salida del siguiente viaje requiere las reglas de remanente, certificación humana y autorización Auxiliar ya confirmadas.

## 3. Decisiones y auditabilidad

- **Registrar devolución:** conserva producto, jabas, aves, condición y procedencia. No autodeclara disponibilidad comercial.
- **Revisar disponibilidad:** operación con `request_key` idempotente, versión de la partida, actor real y motivo; antes de cualquier producción debe existir decisión sobre quién tiene esa facultad.
- **Habilitar:** exige capacidad explícita y evaluación. No se habilita una devolución por pertenecer al rol `driver` o `administrator` sin asignación.
- **Restringir:** conserva existencias físicas e histórico. No constituye merma, mortandad ni devolución al proveedor.
- **Revisar nuevamente:** se conserva auditoría de la decisión anterior; no se borra historial, no se recalcula kg ni se crea traslado ficticio.
- **Corrección física, cambio de producto, redistribución, venta:** **fuera del prototipo**; requieren transacciones y autorizaciones propias, sin saltarse correcciones con descendientes de P03/P04.

**Seguridad futura:** los permisos deben comprobarse en servidor con identidad real (p. ej., `auth.uid()`), perfil activo, acción concedida y alcance de carga. No confiar en `actorId` proporcionado por navegador, metadatos editables de usuario o RLS `TO authenticated` sin predicado. El simulador no autentica usuarios ni pretende reemplazar RLS. [Guía de seguridad de la API de Supabase](https://supabase.com/docs/guides/api/securing-your-api).

## 4. Implementación y pruebas limitadas a QA

- [`tools/db02f/availability-qa.cjs`](../../tools/db02f/availability-qa.cjs): función pura en memoria, sin conexiones, con partidas ficticias, dos cantidades, condición/procedencia, revisión, permiso sintético, motivo, versión e idempotencia.
- [`tools/db02f/availability-qa.test.cjs`](../../tools/db02f/availability-qa.test.cjs): pruebas `node --test`, incluidas devoluciones no disponibles automáticamente, saldo total vs comercial, revisión y revocación representada por permiso inactivo.
- [`.github/workflows/t2-db02f-conditions-qa.yml`](../../.github/workflows/t2-db02f-conditions-qa.yml): CI sin secretos ni conexiones de base, pruebas puras y protección de alcance.
- [Manifiesto](../../tools/db02d/readiness-gates.json): **P01 OPEN**, evidencia propuesta DB02-F y preguntas pendientes; **NO-GO** para staging y migraciones.

**Advertencia:** la idempotencia de `QADispositionLedger` es lógica **en memoria**, no validación transaccional multiusuario en PostgreSQL. No reutilizar directamente como repositorio productivo. El DB02-E anterior sí comprobó concurrencia de movimientos de dos magnitudes en PostgreSQL descartable, pero no esta decisión comercial.

## 5. Validación funcional pendiente — tres respuestas concretas

1. **Catálogo mínimo:** ¿cómo se llaman las condiciones reales que diferencian un producto vendible de uno que requiere revisión? No proponer una nomenclatura sin conocer la existente en T1 / operación.
2. **Devolución nueva:** ¿es correcto que quede **pendiente de revisión** antes de poder venderla otra vez, o hay devoluciones que se consideran disponibles automáticamente? Indicar el criterio.
3. **Facultad de habilitar/restringir:** ¿quién toma esa decisión comercial, funcionalmente? El Administrador puede asignar el permiso, pero **no** se ha confirmado que sea quien inspecciona o aprueba la devolución.

Una vez respondido, el responsable funcional y TI podrán cerrar el subcontrato de disponibilidad (P01), decidir quién registra digitalmente el vacío (P02) y revisar el mapeo real de permisos (P06).

**No se solicita ni se presume autorización de staging Supabase o de recursos con costo. No ejecutar migraciones ni desplegar UI por esta propuesta.**

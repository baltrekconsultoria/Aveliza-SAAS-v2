# DB-02-N — Escenario sintético T2, C-001 preparado para concurrencia

**Fecha:** 2026-11-23 (America/Lima)  
**Entorno:** Supabase compartido y ya autorizado `tvwjtuotawpamkgtiote`  
**Objetivo:** preparar el único escenario de prueba C-001 para comprobar mediante HTTP/JWT la creación simultánea de C-002, su idempotencia y herencia de permisos.  
**Integración T2/Hostinger:** NO desplegada; PR #30 permanece en borrador.

## Preflight

Consultas de solo lectura antes de insertar: seis tablas `t2` con cero filas; cuenta Administrador QA activa y con rol `administrator`; ficha `DRV-030` ligada a su identidad Auth vigente de rol `driver`; unidad `UNT-016` activa y de tipo `tractor`; sin asignaciones vigentes/futuras de esa pareja, sin rutas actuales/futuras, sin deberes privados T2 y sin cargas T2 en la unidad.

**Nota:** una asignación QA anterior `e2b1c182-ac96-4055-97db-4ada6cb12c06`, vigente el 21/11/2026, sigue guardada como histórico y NO fue alterada en este corte. El QA de este documento es independiente.

## Escritura aplicada

Se ejecutó una **única sentencia atómica** `DO` con `pg_advisory_xact_lock(262,2206)`, bloqueo de perfiles/chofer/unidad e invariantes de no colisión; si alguna validación o comando fallaba, la sentencia entera debía revertirse.

| Objeto | Valor |
|---|---|
| Marca de escenario | `QA-DB02N-FIXTURE-20261123-DRV030-UNT016` |
| C-001 `t2.loads.id` | `10608e68-cd0d-4add-9979-44853e427d6d` |
| Unidad | `UNT-016` |
| Chofer | `DRV-030` (identidad Auth ya ligada, no se alteró vínculo) |
| Asignación QA `public.driver_fleet_assignments.id` | `c2f7e827-08ad-4bd9-9f9d-705f5dc694ec` |
| Marca de asignación | `QA-DB02N-TEMP-20261123-DRV030-UNT016` |
| Asignación vigente | 2026-11-23 a **2026-11-24 inclusive** |
| Vencimiento deberes y grants | 2026-11-25 00:00:00 `America/Lima` |
| C-001 `previous_load_id` | NULL |
| C-002 | NO CREADA: se reserva para prueba de concurrencia |
| `t2.load_readiness` | 1 fila: `physically_empty_certified=true` y `balance_zero_verified=true` como simulación **SINTÉTICA, NO CERTIFICACIÓN REAL** |
| Referencia certificado | `QA-DB02N-FIXTURE-20261123-DRV030-UNT016-SYNTHETIC-CERT-NOT-REAL` |
| Referencia conciliación | `QA-DB02N-FIXTURE-20261123-DRV030-UNT016-SYNTHETIC-ZERO-NOT-REAL` |

Los valores booleanos de readiness no certifican vacío físico ni saldo de cargas operativas: son **fixtures privados T2 exclusivamente para probar el comando de creación de C-002**.

### Deberes QA

| Deber | ID |
|---|---|
| AUXILIAR del Administrador QA | `1615dc4f-a0a1-418b-80f8-a89c1ec2ee0f` |
| CHOFER de DRV-030 | `896cb0ff-15fa-4fde-a6bb-574c5e3eb919` |

### Grants manuales de C-001

| Actor | Acción | Grant ID |
|---|---|---|
| Administrador QA / AUXILIAR | `load.create_next` | `fa848366-74ba-4c2c-9b9f-736431ef3bd5` |
| Chofer DRV-030 / CHOFER | `transfer.record` | `2c4c6b16-af0c-4d71-8371-34b10411fad4` |
| Chofer DRV-030 / CHOFER | `empty.record` | `bb5fe090-2092-4dd9-858a-f284f6890846` |

Los cinco comandos `duty.assign` (×2) y `grant` (×3) se ejecutaron mediante `t2.private_permission_command` con actor Administrador QA y claves independientes, dejando **5 operaciones y 5 eventos de auditoría**.

### Request keys de seed — conservar para limpieza selectiva

```text
e1af004e-70b7-4206-9de2-5580414d78ad duty.assign AUXILIAR
7b2d828c-a7fa-45f1-84d0-fd247c8fd0d1 duty.assign CHOFER
59f3559a-d980-4724-990b-fef972434ea4 grant load.create_next
25d367dc-b52f-4f11-8870-e91cfb5978b1 grant transfer.record
7e256eb0-a86b-4384-b91e-c7102d9ace1d grant empty.record
```

## Postflight independiente (PASS)

- C-001 exactamente **1**, con `previous_load_id IS NULL`, unidad y Chofer esperados.
- Asignación QA nueva exactamente **1**, vigente, única para Chofer y para la unidad.
- `t2.operational_duties` QA activos **2**.
- `t2.action_grants` activos **3**.
- `t2.permission_operations` **5**, eventos audit **5**.
- `t2.private_permission_allowed(admin,C-001,'load.create_next') = true`.
- `t2.private_permission_allowed(chofer,C-001,'transfer.record') = true`.
- `t2.private_permission_allowed(chofer,C-001,'empty.record') = true`.
- `t2.private_permission_allowed(chofer,C-001,'load.create_next') = false`.
- `t2.private_permission_allowed(admin,C-001,'transfer.record') = false`.
- C-002 **0** (todavía no se han realizado solicitudes concurrentes).

**Alcance de PASS:** verificación de estado y predicados SQL del escenario; **no** implica validación HTTP de mutación ni simultaneidad demostrada.

## Reglas de operación siguiente

1. TI deberá autenticarse por HTTPS con cuenta Administrador QA y obtener su JWT localmente, sin compartirlo en chat.
2. Ejecutar dos solicitudes independientes y realmente simultáneas de `load.create_next` con C-001 y el perfil Auth vinculado a DRV-030. Ensayar mismo `request_key` y claves distintas en **escenarios separados**; para el segundo ensayo puede necesitarse una nueva carga raíz sintética o reinicio limpio, pues C-001 solo admite una sucesora.
3. Registrar resultados: un único sucesor, exactamente dos grants heredados, trazabilidad de request key, exclusión mutua, replays, y revocación de permisos según `LOAD_ONLY`/`SUBTREE`.
4. No mezclar fechas: la asignación vence tras 24/11 y los permisos 25/11 a las 00:00 Lima. Si el QA se realiza después, detener y reautorizar una nueva ventana de prueba; no alterar históricas ni prolongar sin preflight.

## Limpieza obligatoria pendiente

**NO ejecutar ahora**; C-001 se mantiene para las pruebas de concurrencia. Los vencimientos detienen autorizaciones pero **no borran filas**. Al finalizar, diseñar y ejecutar limpieza transaccional **solo** con IDs y marcadores QA:

- Construir recursivamente las cargas sucesoras de C-001 e identificar todos los grants heredados y audit events asociados, incluidos los de la revocación.
- Identificar `permission_operations` por request keys de los cinco comandos seed y de los eventos relacionados a esos grants/cargas. Revisar también revocaciones de deberes si las hubo.
- Respetar claves foráneas al borrar: auditoría dependiente → operaciones QA → grants descendientes y raíz → `load_readiness` → cargas sucesoras y C-001 → deberes QA → asignación pública `c2f7e827-08ad-4bd9-9f9d-705f5dc694ec` **solo si** coincide marcador y pareja.
- Verificar al final **0 filas** por los IDs/marcadores, sin truncar tablas ni eliminar cualquier ruta, perfil, conductor, flota ni asignación histórica.
- El registro QA anterior `e2b1c182-ac96-4055-97db-4ada6cb12c06` del 21/11 aún existe y requiere limpieza específica por su acta propia; nunca borrarlo por patrón general.
- Aprobación funcional y QA de concurrencia continúan pendientes; PR #30 NO GO para producción.

**Decisión:** Dejar C-001 preparado, sin C-002, para evaluar atomicidad de creación y herencia mediante sesiones independientes en la siguiente fase.

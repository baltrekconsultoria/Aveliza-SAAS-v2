# PES-F2 · Preview con Supabase real

Estado al 30/12/2026: **desplegado, conectado y listo para la revisión conjunta**.

## Despliegue

| Dato | Valor |
| --- | --- |
| URL | https://avelizafase2-evaluacion-alexiscasasrs-projects.vercel.app |
| Despliegue | `dpl_3bdFrHPwdrZS8845JcwMWx3Kg67P`, entorno Preview |
| Proyecto | `avelizafase2` (equipo `alexiscasasrs-projects`) |
| Código | `677a3a0` (`development`, PR #61) |
| Supabase | `tvwjtuotawpamkgtiote`, solo con la clave publicable |
| Acceso | Sesión de Vercel obligatoria (302 sin ella) y luego ingreso de la app |
| Producción | Sin cambios: sigue en `dpl_FH2xoBHXsHFjvhdKCJ782xcsZL9M` |

## Primeras pruebas (cuenta de supervisión, jornada 02/12, sin guardar)

| Prueba | Resultado |
| --- | --- |
| Inicio de sesión contra Supabase real | Correcto |
| Selección de pedidos | 208 verificados; 4 sin verificar (409) |
| Asignación de camiones | 4 camiones; QA-T2-E3 45/45 jabas con salida autorizada, 3 sin confirmar |
| Precarga de densidades | Registradas para 30 pedidos; quedan 106 «líneas sin equivalencia» por revisar |
| Catálogo de jabas | Visible; JR y CI deshabilitadas («Sin tara registrada o inactiva») |
| Tablero de Pesadas | Abre con las listas guardadas |
| Separación de permisos | Sin pestaña Maestros ni anulación de supervisión para esta cuenta |
| Registros de evaluación existentes | Se leen (revisión 33) |

Comprobado después: ninguna evaluación guardada cambió. Consultar la jornada sí registra permisos de lectura y cantidades verificadas de los pedidos en las tablas de evaluación, igual que en producción. No se probó ninguna escritura manual.

## Arreglo de acceso (aprobado y desplegado el 30/12)

Las cuatro funciones aceptan ahora también `https://avelizafase2-evaluacion-alexiscasasrs-projects.vercel.app` (protegida: 302 sin sesión de Vercel).

| Función | Versión anterior → nueva |
| --- | --- |
| `p07-verified-order-read` | 19 → 20 |
| `f2-order-limits` | 3 → 4 |
| `f2-delivery-zones-read` | 4 → 5 |
| `f2-customer-search` | 1 → 2 |

Antes de desplegar, lo publicado coincidía con el repositorio. Después: producción y Preview 204, otra dirección 403, llamada sin sesión 401, `verify_jwt` sin cambios, web de producción 200. Cinco pruebas de las funciones en verde.

El código de las cuatro funciones se sube a `development` desde la rama `feature/avz-preview-origen`. Reversión: volver a desplegar las cuatro desde `677a3a0`.

## Bloqueado por SQL sin instalar

| Función | SQL | Indicador |
| --- | --- | --- |
| Captura manual y pollo suelto | `20261228100000` y `20261229100000` | `VITE_F2_MANUAL_CAPTURE` apagado |
| Maestro de jabas | `20261229110000` | `VITE_F2_CRATE_MASTER` apagado |
| Botón de anulación para supervisión | `20261229120000` | se oculta solo |

## Habilitado en el paquete

Los mismos indicadores que producción: persistencia de evaluación, confirmación de camiones, maestros T2, acciones DES, límites por pedido, redistribución por sexo, cierre sin recepción, anulación, lectura selectiva, reparto, jornada por sede y pedido adicional. Lleva un aviso fijo «PREVIEW · EVALUACIÓN CON DATOS REALES».

## Cuidado al revisar

- El Preview y producción **comparten los registros de evaluación**.
- La pantalla **Maestros** (solo administradores) escribe choferes, vehículos y unidades de flota reales.
- Inventario real apagado en el servidor; la evaluación solo mueve saldos de `SYNTHETIC_QA`.
- Las listas cerradas en el Preview guardan su agrupación; la versión publicada la descarta si vuelve a guardar esa jornada.
- El permiso de jornada del 02/12 vence el 01/01. Las personas con función T2 pueden abrir de hoy a +7 días.

## Plan de SQL (pendiente de aprobación)

Antes: confirmar que hay respaldo reciente del proyecto y que nadie está guardando.

Cada archivo de `supabase/candidates/` trae su propia transacción. Se ejecuta uno por vez, en este orden, y se verifica antes de seguir.

| N.º | Archivo | Cambia | Reversión (`.rollback.sql`) |
| --- | --- | --- | --- |
| 1 | `20261228100000_f2_evaluation_capture_net` | Regla: neto = bruto − jabas × tara. Afecta también a producción | Directa |
| 2 | `20261229100000_f2_eval_manual_capture_and_grouping` | Admite origen manual, pollo suelto y agrupación; parchea `f2_eval_session_save` | Se niega si ya hay pesadas manuales |
| 3 | `20261229110000_f2_eval_crate_master` | Amplía `crate_tares`, crea historial, **permiso nuevo**: `is_admin()` para `f2_eval_executor`; JR y CI quedan inactivas | Se niega si el maestro ya se editó |
| 4 | `20261229120000_f2_eval_supervision_read` | Función de solo lectura | Directa |

Impacto en datos actuales: 7 pesadas, ninguna sin jabas ni con neto descuadrado; 0 anulaciones.

**Riesgo abierto:** el pollo suelto (0 jabas) no se ha probado contra todos los disparadores reales; las salidas exigen jabas mayores que 0. Probar la cadena completa en local antes de encender la captura manual.

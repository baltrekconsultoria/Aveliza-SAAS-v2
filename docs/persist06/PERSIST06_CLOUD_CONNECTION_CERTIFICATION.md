# PERSIST-06C.3.3b | Certificación de conexión Cloud
Fecha: 25/11/2026. Proyecto compartido: tvwjtuotawpamkgtiote. Rama feat/f2-t2-persistence-foundation-20261125.

## Estado de entrada
84 migraciones; 53 tablas con RLS forzada, 18 funciones, 114 políticas y cuatro roles privados instalados. Revisión MCP de esta sesión: ambos controles OFF, 4 NOLOGIN, cero claves de firma, bindings y admisiones. Los roles RO/RW no tienen acceso efectivo a tablas de public/auth/t2/t2_inventory_qa/t2_p06_qa. No existe función Edge P06 publicada. #51 permanece abierto para A3; no se reutiliza.

## Matriz de certificación
| Prueba | Evidencia requerida | Estado |
|---|---|---|
| SQL y ACL alojados | consulta de catálogo, historial y postflight de 84 migraciones | PASS previo, OFF reconfirmado |
| HTTP + transacciones desechables | CI df2374e99e6346ca9b02468075302708efc804cc | PASS 4/4 |
| Driver postgres.js 3.4.7 + TLS local | job cloud-write-core nuevo: TLS real, CA y hostname erróneos rechazados, contraseña equivocada, commit, recuperación RO y logout | pendiente CI |
| Runtime Deno/Edge y empaquetado | check/runtime de entrypoint y dependencias fijadas | pendiente |
| Pooler alojado | certificado oficial CA, verify-full, roles reales, TLS y transacción efectiva | bloqueado por LOGIN/credenciales no provisionadas |
| Auth real y admisión | cuentas QA nominadas, token válido, session_id exacta, revocación | bloqueado |
| Recuperación/ventana TI | respaldo restaurable acreditado y ventana aprobada para activación | pendiente |
| Proyección de permisos R7 | snapshot seguro, control ON y permiso real por entidad/módulo | pendiente |
| Netlify QA | sitio separado, no sustitución de standalone sin gate | pendiente |

## Ejecución controlada propuesta (NO ejecutar sin puertas)
1. TI confirma respaldo restaurable y ventana acotada; identifica dos cuentas QA autorizadas (administrador y operador según alcance) y origen HTTPS exacto. No copiar cuentas, stock, SharePoint ni datos productivos a QA. No enviar JWT, contraseñas, claves HMAC o CA privada por chat.
2. Acreditar empaquetado runtime Deno y contrato de proyección de capacidades. Configurar endpoint P06 nuevo, flags explícitos false por defecto; no reutilizar secretos, roles, endpoint A3, SUPABASE_DB_URL administrativo ni service_role. Revisar exposición HTTP/CORS y tamaño/tiempos.
3. Obtener CA oficial de Supabase Dashboard; configurar pooler de sesión 5432 y roles dedicados, verify-full, TLS hostname exacto. Aprovisionar contraseñas y claves HMAC aleatorias distintas mediante canal seguro, sin registro de valores en logs o Git. Abrir LOGIN sólo de RO en primera ventana; controles SQL OFF hasta confirmar identidad efectiva del login, cifrado, negación de tablas y rechazo de llamadas no autorizadas. Verificar que PUBLIC no conceda privilegios peligrosos en esquemas existentes antes de LOGIN. NO habilitar escritor sin read-only positivo.
4. Admisión explícita Auth actor -> perfil QA sintético, sesión exacta, permisos operativos y vigencia acotada. Semillas exclusivamente sintéticas, revisadas y reversibles. Activar control maestro con expiración; lectura positiva/negativa y recuperación de recibo. Luego, sólo con autorización y prueba satisfactoria, abrir RW y control de escritura por módulo con expiración. Probar una asignación sintética, saldo, auditoría, replay, fallo de confirmación, revocación; no registrar datos reales.
5. Cierre obligatorio aun ante fallo: control escritura OFF y luego maestro OFF; revocar admisiones, retirar claves, cerrar conexiones y roles RO/RW NOLOGIN, invalidar contraseñas temporales, desactivar endpoint/flags; verificar 0 admisiones vigentes, 0 sesiones activas de roles, 0 claves y no cambios productivos. Conciliar recibos antes de limpieza; no borrar movimientos sin revisión. No confundir NOLOGIN con terminación de sesiones ya abiertas.
6. Conservar evidencia agregada y códigos sanitizados, no tokens/payload sensible. Si hay error de conexión, no cambiar a postgres ni omitir TLS; diagnosticar por categoría y dejar OFF. Cierre #51 es independiente.

## Alcance del ensayo CI
Se instala postgres.js 3.4.7 con lockfile aislado; se usa el mismo adaptador de transacción compartido y los ports HTTP/SQL del candidato, contra PostgreSQL 17 desechable con CA/servidor efímeros. El setup exige host loopback, DB desechable y contenedor postgres del job. LOGIN/secretos se generan sólo en ese job, se deshabilitan al cierre. Auth es fixture; no se conecta al pooler Supabase, no demuestra compatibilidad Edge/Deno ni sesión real. Prueba de respuesta perdida se inyecta después de COMMIT, no simula caída de red física. No despliegues ni provisión remota.
Referencias: https://supabase.com/docs/guides/functions/connect-to-postgres ; https://supabase.com/docs/guides/auth/sessions ; https://supabase.com/docs/guides/platform/backups ; https://supabase.com/changelog.md (revisado 25/11/2026; CLI v3, TLS HTTP API y upgrade PG 17.11 se mantienen como revisión operativa, sin actualización en este corte).

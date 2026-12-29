# F2-LIVE.31 — frontera experimental de identidad y RLS

**No instalable ni certificado.** Laboratorio PostgreSQL aislado para estudiar identidad y alcance, sin Supabase, JWT, ni servicios remotos. Los roles de conexión independientes representan identidades sintéticas autenticadas por PostgreSQL; `session_user` no reproduce un gateway ni valida firmas. Ningún GUC o actor suministrado por cliente se considera autenticación. La tabla privada contiene vigencia/revocación sintética; no representa `auth.sessions`.

Un helper privado `SECURITY DEFINER` con dueño `NOLOGIN NOBYPASSRLS`, search_path vacío y permisos de lectura acotados resuelve la identidad de sesión; un segundo helper comprueba su ámbito. La tabla de lectura tiene RLS forzada con predicado por ámbito y no admite DML desde clientes. La política auxiliar de la tabla privada es amplia para el único dueño del helper; su aislamiento depende de sus privilegios y de que no existan funciones adicionales. No es un modelo aprobado para producción.

Usar exclusivamente una base desechable `f2_identity_f31_qa` o sufijo numérico en un clúster aislado, nunca puerto 58474. `01-schema.sql` requiere administrador de laboratorio, crea roles y esquema nuevos, y `02-test.sql` usa únicamente datos sintéticos. Las pruebas con `SET SESSION AUTHORIZATION` requieren superusuario local; sirven para ensayar la política SQL, no prueban autenticación de conexiones o JWT. Ejecutar también pruebas con conexiones independientes reales y auditoría de memberships si el laboratorio lo permite.

Integración futura: Data debe definir el vínculo server-side entre token validado y `auth.uid()`/sesión efectiva, aislar dueño y funciones privadas, acreditar scopes/revocación y transacciones, y probar gateway real con JWT válidos, manipulados, ajenos, vencidos y revocados. Una prueba de RLS no sustituye ese gate; no conectar la unidad F30 hasta que se certifique el contrato completo.

## Evidencia local

El responsable del clúster informó que `01-schema.sql` y `02-test.sql` terminaron con `f31 fixture assertions passed` en `f2_identity_f31_qa`, `127.0.0.1:58491`. Después se hicieron dos conexiones PostgreSQL independientes y de solo lectura: `f31_alice` no vio filas una vez revocado su ámbito, y `f31_bob` vio exclusivamente el recurso sintético `b`. Ambas consultas devolvieron su `session_user` esperado. Estos resultados prueban únicamente el comportamiento del clúster local y sus credenciales sintéticas, no validación JWT, gateway, revocación concurrente ni pertenencias o privilegios de Supabase.

SHA-256: esquema `b23f8cc5787aa7a1e0c7f5811839d06ea5d1df3685295158c0a363ab55d9a285`; pruebas `73732aacf9cbed17206e952cbc690fd656e40cb69bc14cd516e90afd2e51cbe4`. Verificar estos hashes antes de repetir.

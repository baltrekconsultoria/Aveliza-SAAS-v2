# AVZ-PES-02B — regresiones, concurrencia e históricos

Base ed2c7b4, rama codex/avz-pes-01. Local, no instalado ni publicado.

## Densidades

En PostgreSQL 18, la base sintética existente se creó con encoding SQL_ASCII y locale C. La fixture T2 original falló en am=[] antes de instalar PES-02. La misma consulta devolvió {} tanto sin como con PES-02; sin tilde, Rocio devuelve {8,9}. Bajo SQL_ASCII la normalización existente en el candidato T2, con literales UTF-8, actúa por bytes: Rocío (hex 526f63c3ad6f) se transforma en rocauo (726f6361756f). Esto es una incompatibilidad entre la fixture local y la configuración de base; no fue introducida por PES-02. No se modificó el candidato certificado. No se infiere de esto la configuración remota.

En PostgreSQL 17.6 de referencia (UTF8, Spanish_Peru.1252), la fixture original completa pasó y la consulta de Rocío devolvió {8,9} tanto antes como después de PES-02. Las pruebas de captura, dos carreras y reversión también pasaron.

## Permisos, sede e históricos

El guardia PES-02 toma ahora FOR SHARE sobre las filas existentes de day_members y supervisor_scope antes de revalidar. En PG17, una revocación previa bloquea y luego rechaza la captura; si la captura empieza primero, la revocación de membresía espera. actor_scope ya tiene FOR SHARE en require_scope y se comprobó en ambos órdenes. Supervisión: revocación primero comprobada. Se deben revisar orden y deadlocks con revocadores reales; las pruebas son sintéticas.

SITE_CHANGE reproduce un límite abierto: una actualización no confirmada de site_users no bloquea la lectura de sede y la captura puede completar antes de que se confirme el cambio. No se amplió acceso al maestro de sedes ni se cambió su administración. Es necesario acordar un protocolo compartido que cubra ambos escritores, ausencia de mapeo y fallback de sede única, y probar ambas carreras antes de integración operativa.

Snapshot histórico sintético con captura en camión no confirmado: re-guardar sin cambios se acepta; añadir una captura nueva sin confirmación se rechaza; alterar la histórica se rechaza. El candidato no valida retroactivamente las capturas existentes. Queda pendiente evaluar, con autorización y sin alterar datos, qué sesiones existentes requieren tratamiento antes de cualquier instalación.

Pruebas PG17: fixture original T2 PASS; captura compartida/rechazos/recarga PASS; carreras de captura y confirmación PASS; carreras de actor_scope/membresía/supervisión PASS en órdenes indicados; carrera de sede reproduce el límite anterior; históricos PASS; reversión PASS. No hubo CI remota, Auth/PostgREST real ni validación de infraestructura remota.

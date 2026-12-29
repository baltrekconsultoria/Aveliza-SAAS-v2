# NET-09-RO: paquete D2 en preparación — NO AUTORIZAR INSTALACIÓN

Destino previsto: proyecto Aveliza comunicado por el operador. La candidata versionada fuera del flujo automático está identificada y certificada parcialmente; no está autorizada para instalación. Los controles y vías pendientes se detallan más abajo.

Referencia de integridad de los **archivos Git de ensayo** en el SHA `f7c997ac1a6ced611920d1a54c44178322a5e397` (SHA256 de los bytes del blob Git, con LF):

| Archivo de ensayo | SHA256 |
|---|---|
| `backend_candidate.sql` | `b95b282c431a02fd4b7a832bc4ca1831750143ee2a1e4535e71622b4a2b3edc1` |
| `f3c_t2_correccion_local.sql` | `3cb9a6a331e8f5f33c7492c8aed5755c51680eaeda4f9fc97a34b6ce878c27f9` |
| `f3c_p07_correccion_local.sql` | `8deee7ee83b2d623d122243561eb37be1165855d568cd5a4e67ac0e62b0d472f` |

No son el hash de una migración aprobada; los archivos del worktree Windows pueden tener otra terminación de línea.

- Objetos previstos: `app_role` y helpers públicos; política restrictiva de notificaciones; esquema privado de lectura, rol ejecutor sin login, concesiones por perfil/ruta/compra y dos RPC. La candidata además modifica dos funciones T2, dos verificadores privados P07 y tres verificadores privados P06 existentes. Se requiere revisión de impacto y regresión de Data.
- Autorización necesaria: instalación concreta por responsable de base, identidades individuales y concesiones acotadas con vencimiento, consultas reales mínimas, origen de Auth y hosting. Ninguna de estas decisiones está concedida por este documento.
- Alta propuesta, aún no ejecutada: responsable Auth crea o invita individualmente mediante un canal administrativo aprobado que **no** asigne roles operativos; el trigger crea perfil inactivo sin rol. Un administrador activo establece `net09_viewer` mediante `admin_set_user_role` y solo después activa mediante `admin_set_user_active`; verificar auditoría y que no existan asociaciones/grants ajenos. El Edge `admin-invite-user` actual no admite el rol nuevo y no debe usarse con un rol temporal. Antes de aplicar, comprobar que el mecanismo Auth administrativo disponible permite esa secuencia y que el frontend ofrece un canal administrativo seguro para las RPC; si no, preparar un cambio mínimo y autorizar su despliegue.
- Gestión: responsable de base aplica concesiones explícitas por usuario, ruta y compra bajo aprobación auditada; verificar denegación de un recurso no concedido. La desactivación debe retirar EXECUTE tanto de wrappers como de funciones privadas, conservando concesiones; recuperación y responsables deben ensayarse sobre el SQL definitivo.
- Preflight: verificar versión, historial, propietarios/ACL, cuerpos de funciones, claims y sesiones, ausencia de colisiones, políticas y vías alternativas, y que el único SQL aprobado coincide con el hash. Confirmar respaldo o estrategia de recuperación autorizada. Tras instalación: verificar objetos, ACL, RLS y denegaciones antes de cualquier consulta de negocio.
- Consulta real posterior sujeta a autorización: una fecha acotada, una página y una ruta explícita, con usuario individual y revisión de red; no registrar resultados comerciales. CSP y hosting separados de NET-08; únicamente origen Supabase aprobado en `connect-src`, clave publicable, sesión en memoria y sin persistencia operativa.
- Edge: las versiones desplegadas y el repositorio no coinciden en todos los archivos; faltan pruebas completas de T2 y de `persist06-qa`. No autorizar publicación hasta verificar sus controles efectivos y determinar si algún ajuste exige despliegue independiente.

## F3C.2 — candidata integrada en revisión

La migración de revisión `migracion_revision/20261128011605_net09_ro_integrated_candidate.sql` consolida NET-09, T2, P07 y los tres verificadores P06; permanece fuera del directorio automático. Comprueba versión, historial, privilegios, ACL, objetos y hashes previos antes de cambiar nada, dentro de una transacción. Los scripts `desactivacion_candidata.sql` y `recuperacion_candidata.sql` conservan concesiones y las barreras de aislamiento. El manifiesto adyacente identifica bytes exactos; ninguna pieza autoriza instalación.

El alta propuesta utiliza Auth individual y asignación administrativa directa de `net09_viewer`, sin rol operativo temporal; cada ruta y compra requiere concesión explícita con vencimiento y revocación. Antes de instalar se necesita aprobación para el proyecto concreto, preflight de catálogo e historial, comprobación del SQL exacto y cierre de las vías Edge y de Storage restantes. Tras instalación autorizada: verificar hashes y ACL, sesiones, lectura por recurso y denegaciones, y mantener desactivación/recuperación disponibles. Hosting conectado requiere CSP y variables públicas acordes al origen autorizado, sin secretos en el bundle. La lectura real y el despliegue requieren autorizaciones separadas.

## Evidencia F3C.2

Candidata `20261128011605_net09_ro_integrated_candidate.sql`, hash SHA-256 del blob Git en [SHA256SUMS.txt](migracion_revision/SHA256SUMS.txt); certificado en PostgreSQL 17.12 mediante [run 46094343348](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46094343348), SHA `e0291675027c1a636754ca42cc0fdc95edb19581`. Las 87 migraciones se ensayaron con Auth/Storage sustituidos y 14 semillas anonimizadas en copia temporal. Pasaron tres órdenes, rutas positivas, controles T2/P06/P07, proyección y G4; no implica equivalencia integral con alojamiento. [Run 46094343396](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46094343396) pasó Auth y PostgREST reales en Supabase local desechable, incluida desactivación y recuperación con concesiones existentes. Storage y Edge exactas requieren su evidencia específica. La sesión de prueba usa usuarios, claves, rutas y datos sintéticos.

El [run 46094621090](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46094621090), SHA `9e3f52a4ddc78d6873814bcf862f1aa539098742`, repitió el ensayo de servicios e incluyó Storage real: administrador lee un objeto privado inventado, y el perfil NET-09 con asociación histórica de conductor no puede leerlo ni subir otro. No cubre todos los buckets, R2 ni handlers Edge. El SQL candidato permanece idéntico al del run PG17.

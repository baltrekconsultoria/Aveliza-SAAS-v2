# DB-02-L | Cuestionario de cierre técnico P06 — decisiones de TI

**Fecha:** 2026-11-20. **Decisor:** TI (interlocutor del proyecto).  
**Estado:** PENDIENTE DE RESPUESTAS. Las respuestas se documentarán como aprobación técnica de diseño; no constituyen permiso para cambiar datos operativos ni sustituyen un backup verificable.  
**Antecedentes que no deben preguntarse otra vez:** mismo Supabase Free conectado; sin proyecto adicional; no roles nuevos; Auxiliar/Chofer registran certificado del cliente con permiso; Auxiliar/Administrador habilitan devoluciones; Auxiliar aprueba segunda salida; herencia automática de permisos vigentes del Chofer C-001→C-002 cuando es el mismo camión.

Responder simplemente `Q1=... Q2=...` etc. No publicar correos, UUID, claves o nombres de usuarios de cliente en este documento.

## Q1. ¿Cómo representar la función «Auxiliar» en cuentas existentes?

- **A:** conceder duty T2 **AUXILIAR** a cuentas ya existentes bajo un procedimiento de TI, independientemente del `app_role` dentro de un conjunto de roles permitido y aprobado. No modificar `app_role`.
- **B:** solo cuentas cuyo `app_role` actual sea uno o dos valores concretos entre `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`. Indicar cuál(es), sin datos personales.
- **C:** las cuentas de Auxiliar ya tienen un tipo de cuenta/rol conocido que TI describirá; adaptar mapeo y comprobar antes.

**Propuesta técnica:** B con conjunto mínimo explícito, si el negocio ya tiene roles de Auxiliar dentro del sistema; si la persona hace dos funciones, duty T2 adicional sin tocar el enum. **No suponer que `buyer` es el rol real** por los datos ficticios usados en QA.

## Q2. ¿Qué administradores podrán conceder y revocar permisos T2?

- **A:** todos los perfiles con `profiles.role='administrator'` y `is_active=true`.
- **B:** únicamente **Administradores designados** por TI mediante asignación/alta inicial segura y auditada; se separa `administrator` de la facultad T2 de gestionar.
- **C:** otro modelo: describir.

**Propuesta técnica:** B, principio mínimo privilegio. El alta inicial se efectúa con credenciales de administración fuera del navegador, sin autopromoción.

## Q3. ¿Qué significa «revocar permiso» para una serie C-001→C-002→C-003?

- **A:** retirar solo de la carga seleccionada (`LOAD_ONLY`); los descendientes existentes permanecen.
- **B:** retirar de esa carga y todas sus copias automáticas descendientes (`SUBTREE`).
- **C:** permitir **AMBAS** opciones con selección explícita y visualización de cargas afectadas, indicando modo predeterminado (**propuesta: B global para una revocación de seguridad**, pero confirmar).

**Propuesta técnica:** C con acción global claramente diferenciada; no hacer cascada invisible por accidente. Precisar si una revocación de la carga origen debe afectar futuras herencias: se recomienda **sí** para el grant revocado. Los grants manuales independientes no se deben borrar automáticamente.

## Q4. ¿Qué hacemos si el Chofer cambia entre C-001 y C-002?

- **A:** no heredar derechos al Chofer anterior. El nuevo Chofer recibirá permisos después de asignación expresa del Administrador a C-002.
- **B:** no heredar al anterior; asignar automáticamente al nuevo Chofer un perfil **preaprobado** de acciones del Chofer, solo después de verificar reasignación oficial en sistema.
- **C:** política específica de operación a definir.

**Propuesta técnica:** A para la primera versión. La herencia automática ya confirmada se mantiene para **el mismo Chofer que sigue asignado al mismo camión**.

## Q5. ¿Cuánto dura un permiso operativo otorgado inicialmente?

- **A:** mientras el Chofer esté activo y asignado a la carga/camión, **hasta revocación** del grant (sin caducidad obligatoria); soportar expiración opcional.
- **B:** caduca al término de turno/jornada/fecha definida; especificar unidad de tiempo.
- **C:** hasta cierre de carga, pero el permiso de Chofer **se hereda a la siguiente carga** como una nueva concesión operativa que conserva la regla autorizada.

**Propuesta técnica:** A con caducidad opcional, nunca extender la caducidad de un grant al heredar y denegar siempre si el perfil/roster está inactivo. No trasladar automáticamente permisos a otro Chofer.

## Q6. ¿Quién puede crear formalmente C-002 (no «autorizar salida»)?

- **A:** solo Auxiliar autorizado.
- **B:** Auxiliar o Chofer autorizado pueden **crear la siguiente carga**; su salida continúa aprobándola exclusivamente el Auxiliar.
- **C:** Administrador y/o otra función distinta. Especificar.

**Propuesta técnica conservadora:** A si la operación real lo permite; esta pregunta es necesaria porque **crear C-002** inicia la herencia automática y no debe estar autorizado implícitamente por `transfer.record`.

## Q7. ¿Cuál interfaz segura elegimos entre frontend T2 y PostgreSQL?

- **A:** capa backend/Edge Function con JWT de usuario verificado, comprobación por cuenta/acción/carga y transacción privada de BD. El backend debe aplicar autorización explícita incluso si usa credenciales privilegiadas que saltan RLS.
- **B:** funciones RPC/SQL bajo roles mínimos, con `auth.uid()`, RLS y `EXECUTE` estrictamente controlado; nunca exponer funciones elevadas a `PUBLIC`.
- **C:** otro backend existente o arquitectura específica; describir.

**Propuesta técnica:** A para operaciones de escritura críticas en T2, con RLS adicional como defensa en profundidad; decidir detalles de conexión a BD y controles para evitar bypass.

## Q8. ¿Disponemos de respaldo verificable y ventana autorizada de cambios en la BD compartida?

- **A:** sí, **se verificó** que hay respaldo/exportación actual y procedimiento de restauración, y TI define ventana de mantenimiento/rollback. No compartir secretos.
- **B:** no todavía; preparar backup/ensayo antes de DDL operativo.
- **C:** esperar activación del plan Pro y verificar que **existe un backup restaurable**, no asumir que el upgrade lo generó.

**Recomendación:** si no es A, **no aplicar migración real** `t2` ni permisos de cuentas; seguir con DDL preparado y pruebas descartables. La prueba privada `t2_p06_qa` ya ejecutada es un caso distinto.

## Cómo procesaremos tus respuestas

1. Registrar respuesta explícita por pregunta con fecha, sin datos personales.
2. Si Q1–Q7 quedan decididas, cerrar **diseño técnico** de P06 y generar migración real desde CLI vigente, con pruebas de concurrencia, SQL estático y RLS. **P06 no se declara implementado** hasta QA con cuentas JWT.
3. Si Q8 confirma backup, preparar ventana de implementación en **el mismo Supabase** y plan de reversión. Si no, no tocar producción.
4. El gate P01 (condiciones/mermas/aves sueltas) es independiente y no se cerrará automáticamente por aprobar permisos.

**Importante:** el usuario es TI y puede confirmar decisiones técnicas, pero no debe sobreentenderse que aprobó cambios irreversibles en producción por responder opciones. Los cambios concretos se mostrarán antes de ejecutarse.

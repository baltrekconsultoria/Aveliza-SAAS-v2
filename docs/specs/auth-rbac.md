# Spec — Auth / RBAC

Ver también: [../BUSINESS_RULES.md](../BUSINESS_RULES.md#roles) (detalle) · [../AUTH_BOOTSTRAP.md](../AUTH_BOOTSTRAP.md) · [../AUTH_USER_PROVISIONING.md](../AUTH_USER_PROVISIONING.md)

**Problem.** Controlar qué puede ver/hacer cada tipo de usuario (administrator/buyer/t1_programmer/driver) tanto en la UI como en el backend, sin depender de que la UI oculte botones como única barrera.

**Business requirements.** Cuatro roles fijos en `profiles.role`. La autorización nunca se deriva del payload de sign-up. Un `driver` además necesita `drivers.profile_id` vinculado para operar Mi Carga (ver [AUTH_BOOTSTRAP.md §7](../AUTH_BOOTSTRAP.md#7-driver-profile-linkage)).

**Non-functional requirements.** Ningún secreto de servidor en el cliente. Bootstrap del primer administrador es un procedimiento manual, único, fuera de las RPCs normales.

**Roles.** Ver matriz completa en [BUSINESS_RULES.md](../BUSINESS_RULES.md#roles).

**Acceptance criteria.**
- Un usuario sin rol/perfil activo no puede acceder a ningún módulo (`RoleGuard` + RLS).
- `t1_programmer` nunca recibe `price_per_kg` en `route_detail`.
- Un perfil `driver` sin `drivers.profile_id` recibe `driver.profile_not_linked`, mapeado a mensaje amigable, en toda RPC de Chofer.
- El primer administrador solo puede crearse por el procedimiento de bootstrap (privilegiado, fuera de banda) — nunca por la app.

**Data model impact.** `profiles`, `profile_access_audit`, `drivers.profile_id`. RPCs: `current_user_role`, `is_active_user`, `is_admin`, `admin_set_user_role`, `admin_set_user_active`, `set_display_name`.

**Security / RLS impact.** Cada tabla de negocio filtra por rol vía `current_user_role()`/`is_active_user()`/`is_admin()`. Ver matriz completa en [DATABASE.md](../DATABASE.md#rls--patrón-por-grupo).

**Offline impact.** La sesión debe seguir resolviéndose localmente (sin round-trip de red) para que el Chofer pueda seguir usando la app offline con una sesión ya válida/cacheada.

**Migration impact.** Fundación en `20260724222116_auth_roles_foundation.sql` y `20260727212509_auth_function_privilege_hardening.sql`.

**QA checklist.** Ver `docs/AUTH_MIGRATION_TEST_PLAN.md` (histórico, 25/25 pruebas críticas pasaron localmente). Caso adicional confirmado en esta auditoría: perfil `driver` sin vínculo → mensaje amigable, no error técnico.

**Definition of Done.** Cumplido — funcionalidad en producción.

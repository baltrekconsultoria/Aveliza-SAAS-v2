# INT-04 A2 hardening — preparación, NO GO remoto
Base: 4caddcc542732eb445ff25e1a24520938285148f. Alcance: solo preflight de metadatos, no permission.check ni mutaciones.

## Cambios
- Conexión T2_INVENTORY_PILOT_DB_URL exclusiva, sin fallback a SUPABASE_DB_URL.
- Transacción READ ONLY y statement_timeout 5s; perfil activo y catálogo en la misma transacción.
- El indicador de grants no puede resultar favorable si faltan tablas.
- Correlación en éxito y error SQL; sin tokens o payload en logs.

## Gate pendiente de rol
No aprovisionar en remoto. Diseñar rol LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS sin permisos de escritura, ni membresías privilegiadas. Debe poder verificar únicamente perfil activo administrador mediante mecanismo RLS revisado (no conceder acceso general a perfiles), consultar catálogos y comprobar privilegios de los roles web. Revisar grants efectivos heredados de PUBLIC; validar en PostgreSQL descartable antes de autorizar. Sin conexión válida, 503. No usar postgres como fallback.

## QA pendiente (no ejecutado)
401 JWT ausente/inválido/vencido/otro proyecto; 403 usuario fuera de allowlist, chofer, administrador inactivo, origen no permitido y operación distinta de preflight; 200 administrador QA con nueve tablas, RLS forzado, sin SELECT web ni comando mutante; 404 flag OFF; 503 configuración incompleta; 413 payload excesivo; 400 JSON inválido; 405 método no permitido. Probar ausencia de escrituras y regresión t2-permissions v3. Verificar con JWT reales solo tras autorización A2.

## STOP
No desplegar, no publicar Netlify, no aplicar SQL, no cambiar secretos. Antes de actualizar una rama comprobar automatismos GitHub/Netlify. Advertencias preexistentes 2 anon/51 authenticated SECURITY DEFINER y 23 RLS sin políticas: clasificar dependencias, no revocar en bloque. Backup restaurable no verificado. A3/A4 NO GO.

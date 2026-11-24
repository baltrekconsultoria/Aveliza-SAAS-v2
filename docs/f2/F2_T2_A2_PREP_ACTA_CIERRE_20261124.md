# Acta A2-PREP — 24/11/2026
Dictamen: PASS de pruebas de preparación en fixture; PASS CON OBSERVACIONES para cierre documental; NO GO para activación remota. Código certificado: 7e14f977f0919d3f8af722e551ffb2ab948f91b5.
## Evidencia
- CI https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45479534784 : 20 passed, 0 failed; lint, INT02/03/04B, Deno check, QA build y aislamiento PASS.
- RBAC https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45479534685 : PostgreSQL 17 descartable, restauración A1, creación de rol/política, verificaciones ACL/RLS y rollback PASS; marcador INT04_A2_RBAC_DISPOSABLE_PASS.
- Consulta de catálogo remoto de solo lectura: 9 tablas inventory, 9 FORCE RLS.
- Workflow secundario INT02 https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45479531454 : failure sin jobs; causa no acreditada. Contrato INT02 sí pasó en CI principal.
## Límites
Fixture no reproduce todos los ACL, extensiones ni transporte del proyecto alojado. No se ha probado inicio de sesión real del rol, escalamiento desde sesión no privilegiada, ni JWT reales. GUC de actor es contexto confiado por Edge, no barrera frente a credencial DB comprometida. Rol NOLOGIN en script de revisión; no se aprovisionó remotamente. No se ha verificado recuperación de backup. No se certifica ausencia total de riesgos por SECURITY DEFINER legado.
## Gate A2.7
Antes de activar: resolver/aceptar fallo secundario; autorización TI explícita de ventana y cambios RBAC/secretos/Edge; revisión efectiva de ACL de esquemas, secuencias, funciones, políticas y roles en proyecto real; validar conexión dedicada y TLS, allowlist de administradores QA y origen, recuperación/rollback. Pruebas reales 401/403/200, flag OFF, deriva 503, verificación sin escrituras ni regresión T1/P06. No Netlify ni A3/A4. No usar credenciales privilegiadas como fallback. Scripts de revisión fuera de migraciones automáticas.

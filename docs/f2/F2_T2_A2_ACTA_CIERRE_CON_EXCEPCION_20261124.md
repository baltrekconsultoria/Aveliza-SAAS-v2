# Acta A2 — 24/11/2026
## Dictamen
PASS CON EXCEPCIÓN TI para las pruebas ejecutadas; cierre operativo condicionado a confirmar flag OFF tras el último intento QA05. NO GO A3/A4. TI instruyó omitir QA05 tras fallos de autenticación de la cuenta de prueba; no se declara PASS de esa prueba ni se elimina el control. No se presume aceptación de otros riesgos.
## Evidencia
Código TLS: 723eee382cf4e229b4d2e3083bd148815fcac3dc. CI principal PASS: https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45494079860 ; RBAC PG17 PASS: https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45494079904 . Workflow secundario INT02 failure: https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45494077239 ; causa no acreditada, contrato cubierto en CI principal.
Edge t2-inventory-pilot despliegue TLS v6 (la versión anterior observada era 5), JWT obligatorio; rol dedicado Session pooler 5432, CA explícita, sin fallback privilegiado. Cambios de secretos posteriores pueden incrementar versión; no se certifica número actual sin nueva consulta.
- QA01 sin JWT 401; QA02 JWT inválido 401.
- QA03 404 PILOT_DISABLED confirmado antes de reabrir ventana QA05. Confirmación OFF final pendiente.
- QA04/QA08 HTTP 200 PREFLIGHT_ONLY, request 1dc7c0bf-f4d7-476b-907a-51eb49ceb3f5: schema_present, rls_forced, client_select_grants_denied true; command_present y write_enabled false. Conexión local TLS también PASS con current_user=session_user=aveliza_t2_canary_ro, read_only on.
- QA05 NO EJECUTADA / excepción TI: cuenta fuera de allowlist prevista no logró autenticarse; no se obtuvo JWT válido. Riesgo residual de falta de evidencia conectada de rechazo de usuario válido no autorizado.
- QA06 origen no permitido 403 y QA OPTIONS 204.
- QA07 HTTP 403 READ_ONLY_PREFLIGHT_ONLY para operación reserve sintética.
- QA09 postflight estructural: nueve tablas inventory con FORCE RLS, cero filas cada una, sin privilegios de tabla SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER para anon, authenticated, service_role y canary; comando privado ausente; rol restringido, LOGIN, límite 2, default_transaction_read_only=on, sin USAGE t2. Evidencia de catálogo y conteos, no prueba integral de regresión T1/P06 ni de ausencia histórica de escrituras.
## Pendientes y continuidad
Restablecer T2_INVENTORY_PILOT_PREFLIGHT_ENABLED=false y verificar 404 autenticado; no se puede afirmar OFF actual hasta entonces. Mantener A3/A4 bloqueados, SharePoint backlog, sin publicación Netlify. Recuperación de backup no verificada (excepción previa TI); GUC actor no es frontera frente a compromiso de credencial DB. Revisar workflow secundario, completar regresión T1/P06 y QA05 antes de habilitación de escrituras, salvo decisión de riesgo independiente y explícita. Siguiente actividad permitida: preparación documental y QA aislado de A3, sin ejecutar cambios remotos de escritura.

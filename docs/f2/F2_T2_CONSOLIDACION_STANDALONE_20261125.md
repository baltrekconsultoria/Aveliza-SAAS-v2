# Consolidación F2 T2 standalone — 25/11/2026

## Alcance y decisiones
- Rama candidata `qa/f2-t2-standalone-consolidated-20261125`; no publicación automática, no migraciones remotas ni producción. Flag A3 false reportado por TI; SQL OFF/NOLOGIN/0 grants/0 auditorías confirmado en el corte anterior.
- Padre principal A2 cierre con excepción TI `67138c052754a8e602ec1244e56f7dcacbe3813a`, descendiente de A1 `4caddcc542732eb445ff25e1a24520938285148f`; incluye INT02/03/04/04B y seguridad #42, #44. A2 QA05 y confirmación OFF final del canary siguen pendientes según acta; no se declara PASS total.
- Segundo padre Netlify R7 standalone `52a1c8e105a303e7cdb6ae455265ad29e239d457` (#34); seis commits, cinco archivos reconciliados. Se conserva package-lock y versiones parcheadas del padre A2. Sólo se incorpora script build:qa-standalone, .netlify/ ignorado, acta R7, netlify.toml y workflow. Netlify ignore=exit 0 hasta autorización específica; el sitio publicado no se modifica.
- Se extienden cuatro workflows de solo lectura/disposable a esta rama; no se reutiliza el workflow A1 que fija ref y puede hacer push de migración. CI debe probar este SHA: lint, contratos, SQL PG17 efímero, A2 RBAC y handler offline, build aislado y ZIP con proveniencia. QA_DISPATCH_EXPERIMENT=0. No secretos ni llamadas a base real.
- PR #50 A3 y #51 certificación excluidos; no transportar comandos conectados, no A4. SharePoint #41 fuera de alcance.
- #36 DB02N/P06 diverge (291 commits exclusivos frente a A1, 98 del lado A1). #28/#29/#30 pertenecen a esa línea histórica; no fusionar a ciegas. La reconciliación canónica G1 ya está en A1, pero no demuestra equivalencia del árbol completo. Pendiente auditoría específica de deltas, UI y regresión P06. #32 sólo aporta 3 commits exclusivos de estabilización/Hostinger, no se incorpora workflow histórico; la rama #34 provee empaquetado standalone revisado.

## Gates
- [x] Reconciliar padres sin A3.
- [ ] CI exacto del merge: cinco workflows PASS.
- [ ] Auditar delta P06/DB02N y confirmar límites funcionales de standalone.
- [ ] Revisión TI y UAT standalone; autorizar publicación QA separada, quitar bloqueo de publicación sólo bajo esa autorización.
- [ ] Mantener #50 draft y #51 abierto hasta certificación conectada.

No se cierra ningún PR anterior automáticamente: historia y aprobaciones funcionales se preservan.

## Corrección CI heredada
El primer push lanzó cuatro workflows previstos y un fallo INT02 sin jobs (45629751532). Se identificó una línea YAML `run: echo` con dos puntos sin escalar el valor completo. Se convierte en bloque literal y se añade trigger explícito para esta rama. No cambia pruebas, código funcional ni dependencias; cinco workflows deben pasar en el nuevo SHA.

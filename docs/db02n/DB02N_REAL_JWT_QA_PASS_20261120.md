# DB-02-N — Certificación de autenticación HTTP/JWT QA

**Fecha:** 2026-11-20 (America/Lima)  
**Proyecto:** Supabase actual `tvwjtuotawpamkgtiote`  
**Método:** script `scripts/qa/t2PermissionsRemote.qa.mjs`, ejecutado en Windows/Node v22 sobre el endpoint HTTPS desplegado `t2-permissions`, con cuentas QA autenticadas de rol Administrador y Chofer.

## Evidencia entregada por TI

El responsable TI aportó salida del runner con:

```json
{
  "tests": 6,
  "passed": true,
  "probes": [
    {"name":"missing JWT denied","passed":true},
    {"name":"invalid JWT denied","passed":true},
    {"name":"ADMIN cannot act on unrelated load","passed":true},
    {"name":"manager preview is scoped, not found","passed":true},
    {"name":"DRIVER cannot act on unrelated load","passed":true},
    {"name":"driver cannot manage grants","passed":true}
  ]
}
```

**Resultado: PASS — 6/6.** El script obtiene sesiones auténticas mediante Supabase Auth, comprueba el endpoint real por HTTPS y sus respuestas para estos seis escenarios **de solo lectura**. Se ejecutó desde el worktree local QA en commit `61ee6ff`. No se recopilaron JWT, claves ni contraseñas en este documento.

## Interpretación precisa

- PASS para denegación sin JWT/con JWT inválido y ausencia de permiso sobre carga ajena.
- PASS para la vista previa administrativa sobre grant inexistente y para denegación al Chofer que intenta administrar grants.
- Este set **no** comprueba todavía mutaciones HTTP autorizadas, alta de carga, transición de saldo, revocación bajo carrera, ni sesiones simultáneas reales con solapamiento demostrado.
- No se ha validado CORS sobre Hostinger: el runner Node no representa un navegador con Origin.
- Continúa el gate de concurrencia (dos conexiones independientes con misma/diferente request key y verificación de una sola sucesora), más fixture synthetic cleanup y QA funcional P01/P02.
- Integración frontend T2 = **NO GO** hasta completar y revisar estos gates.

## Continuidad propuesta

1. Preparar runner de concurrencia con dos clientes HTTP independientes y cargas **solo sintéticas**; no usar datos operativos.
2. Verificar simultaneidad observable en backend, una sola C-002, herencia acotada, idempotencia, revocación y auditoría.
3. Limpieza específica por identificadores QA, con comprobación final de no persistencia, sin truncar tablas.
4. Aprobar origen HTTPS QA y CORS explícito únicamente después de PASS.

**Estado:** DB-02-N JWT HTTP QA = PASS 6/6; concurrencia real = PENDING; interfaz Hostinger = sin cambios.

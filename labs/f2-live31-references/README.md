# F31 — referencias de programación, fixture aislado

Este borrador prueba cómo rechazar referencias a zonas, pedidos y camiones ajenos al ámbito y secuencias que no correspondan a asignaciones autorizadas. No incorpora JWT, permisos efectivos, datos reales ni integración de aplicación. `actor` es un argumento sintético usado solamente en pruebas SQL: **no es identidad verificada y jamás debe aceptarse como tal en una API**.

El fixture conserva pares explícitos pedido–zona y concesiones sintéticas de cada objeto. Cada asignación requiere zona, pedido y camión autorizados, y un par pedido–zona reconocido. Las secuencias verifican identidad y posición únicas según los tres ámbitos de Data y se vinculan a una asignación incluida: zona asignada, camión asignado, y par camión–pedido asignado. Esta última restricción es deliberadamente conservadora; no autoriza ni define la planificación anticipada de una zona o camión sin asignaciones. Consultar a Data antes de trasladarla al contrato real.

Usar exclusivamente una base desechable `f2_refs_f31_qa` con sufijo numérico opcional, en clúster aislado y nunca puerto 58474. `01-schema.sql` y `02-test.sql` usan fixtures sin datos comerciales. No crea roles ni configura autenticación. Revisión pendiente: identidad server-side, vínculos de origen acreditados, RLS, revocación concurrente, reglas de cobertura y contratación conjunta con Data. No es migración ni se debe publicar.

El responsable del clúster informó la ejecución satisfactoria de `01-schema.sql` y `02-test.sql` en `f2_refs_f31_qa`, puerto aislado `58491`, con `f31 reference fixture assertions passed`. Incluye dos pedidos en un camión, concesiones ajenas, zona/pedido incompatibles, camión desconocido, secuencias no vinculadas, posición e identificador duplicados y revocación secuencial. No se han ensayado carreras ni valores de orígenes reales.

SHA-256 del esquema: `070a5c6dfb97cd9633ce306e21109746fc162a1edadbaaeb664cf2f3d7337b66`. Pruebas: `01258f8a7ec45d54a3696172ab89c505ae12a8017c5da4d9c996300c905147c1`.

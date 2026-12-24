Para pegar en el chat orquestador del proyecto (equipo de Data). No contiene secretos ni datos comerciales.

---

# Aveliza Fase 2 — Novedades desde tu mandato del 24/12 y contexto para continuar

## 1. Qué se hizo (ejecutó Claude Code; Codex en pausa)

- CIERRE-06 instalado y verificado antes de empezar este mandato (funciones T2 sin vencimiento, renovación de jornadas).
- Precarga desde el abastecimiento T1: ave, densidad y envase **solo cuando el registro los trae**; «Selección libre»; aviso de discrepancias con el pedido. Sin equivalencias inventadas («Pollo Brasa» no implica sexo).
- Origen T1 y camiones T2 confirmados a la vez en la columna derecha.
- Listas en posiciones fijas y recuperables; «Carga Nº» como sugerencia (inversa a la entrega, no toca la ruta).
- Pedido adicional y chofer desde el camión seleccionado (se reutiliza FUN-06 y el cierre existente).
- Teclados en pantalla y estación compactada. Sin SQL ni Edge Functions nuevas.
- Documentación para Alexis: estado, instalación y recuperación, permisos y vigencias, balanzas y guía del 28/12.

Rama `claude/avz-integrado-20261223`, código `08b07e3`, documentos a continuación; respaldado en GitHub, sin fusionar a `main`.

## 2. Estado de publicación

**Publicado** el 24/12 (~11:30): `08b07e3`, despliegue `dpl_F9muaRP9LQZaQxzR4yb1rbS3hXiD`. Anterior para recuperar: `fba8403`. Un recorrido con sesión detectó el aviso comercial duplicado en Pesadas; corregido y publicado (~11:50): `b43554d`, despliegue vigente `dpl_3TvFsVSRHufT5fM9nLiZTfZKYw7n`. La sesión no se conserva al recargar la página. La versión vigente se recorrió con sesión sin guardar: precarga, selección libre, teclado en pantalla y 1600×900 correctos.

## 3. Datos del cliente que no estaban en tu mandato

- Usan **dos pantallas táctiles, 1920×1080 y 1600×900, a pantalla completa**, casi sin teclado ni ratón: todo campo necesita teclado en pantalla. Probablemente la grande sea la de Pesadas. 1366 px no es su medida.
- Los choferes usan teléfono: ahí sí hay que cuidar varias resoluciones.

## 4. Hallazgos que condicionan lo que sigue

1. La cuenta de Alexis no tenía función T2 vigente; el 24/12 se le asignó **Pesador sin vencimiento** (sin autorización de salida).
2. Nadie autoriza salidas en jornadas nuevas; la reunión no definió el responsable.
3. La recepción no registra tipo de jaba en las jornadas productivas: la precarga de envase no tendrá dato hasta que se registre.
4. Solo hay un vehículo (QA, 100 jabas) y un chofer activo en el maestro T2, sin relaciones: la columna de destino exige camiones confirmados.
5. Secreto de cliente de Microsoft Entra: vigencia sin comprobar (TI). Si vence, se cortan pedidos, clientes y zonas.
6. Conocidos sin corregir: 403 en la primera apertura de una jornada nueva; fecha bloqueada con jornada cargada; «Sin autorización para esta evaluación» descarta lo no guardado; reparto de jornadas por jerarquía (`20261216290000`) no instalado.

## 5. Contexto de trabajo para cualquiera del equipo

- Fuente de verdad: GitHub y `docs/HANDOFF.md`; documento de entrada `docs/ESTADO_20261224.md`.
- Límites vigentes: SharePoint y T1 solo lectura; sin inventario productivo ni balanzas físicas; sin escrituras de prueba en las jornadas de Roberto; autorización expresa para SQL, publicación y permisos.
- Los cambios de base se hacen con `psql` (archivos en `supabase/candidates/`, con su reversión); la web se publica con la CLI de Vercel (no hay enlace a Git).
- Lección del 23/12: las concesiones de lectura de rutas vencieron en bloque y «no cargaban las compras»; desde CIERRE-01 se conceden solas al abrir la jornada.
- Demostración y pruebas sin datos reales: pila local con Docker (`scripts/qa/desEvalStack.qa.mjs --fun06 --serve`).

## 6. Lo que te pedimos

Si en tu chat hay decisiones, acuerdos con Roberto o Alexis, o pendientes que **no** estén en el repositorio, devuélvelos como lista para incorporarlos a `docs/HANDOFF.md`: quién decide la autorización de salida, destinatarios de avisos de vencimiento, responsable del secreto de Entra, fecha de la prueba de balanzas y prioridades de enero.

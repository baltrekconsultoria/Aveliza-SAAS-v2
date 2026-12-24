Para pegar en el chat orquestador del proyecto (equipo de Data). No contiene secretos ni datos comerciales.

---

# Aveliza Fase 2 — Novedades del 24/12 y contexto para continuar

## 1. Mañana (PUBLICADO)

- CIERRE-06 instalado y verificado (funciones T2 sin vencimiento, renovación de jornadas).
- Precarga desde el abastecimiento T1 (solo lo que el registro trae), origen T1 y camiones T2 a la vez, listas fijas, «Carga Nº», pedido adicional y chofer desde el camión, teclados en pantalla, estación compactada.
- Web vigente: `b43554d`, `dpl_3TvFsVSRHufT5fM9nLiZTfZKYw7n`. Recorrida con sesión, sin guardar.

## 2. Tarde: mandato de estabilización (PUBLICADO e INSTALADO con autorización)

Vigente: `f144a03`, `dpl_B83UqKLLaCLqQnWbsv4mtLhHSivA` (antes de la estabilización: `dpl_3TvFsVSRHufT5fM9nLiZTfZKYw7n`). SQL `20261224180000` instalado, datos intactos.

| Frente | Resultado |
| --- | --- |
| EST-04 apertura de jornada | La apertura se espera antes de consultar; distingue abriendo, sin autorización y error de conexión |
| EST-05 trabajo pendiente | Se conserva ante errores; copia por cuenta y jornada en el navegador con «Recuperar pendiente»; revocación limpia la pantalla |
| EST-06 cambio de jornada | Botón «Cambiar jornada» con guardar o descartar; sin cerrar sesión |
| EST-07 sesión al recargar | Configuración deliberada heredada de la entrada QA (`persistSession:false`), no defecto. No se cambió |
| REND-01 carga | ~3,3 s por pedido. Una ráfaga de 503 dejaba la carga en 2 lecturas paralelas; corregido (simulación: 687 s → 225 s con 400 pedidos). Medido en la web: 208 pedidos en 110 s y 309 en 148 s (antes 218 en ~3 min y 300 en ~5 min, otras jornadas) |
| UX-02 táctil | Estación completa a 1600×900 y 1920×1080; motivos y devoluciones con teclado en pantalla; chofer correcto en teléfono |
| DES-06 salida | Instalado: la autoriza el pesador (confirmado por Roberto el 24/12). Sin salidas reales todavía |

Pruebas: `tsc`, pruebas de pantalla y transporte, pila local completa y modo de salida, recorrido en navegador con datos sintéticos. En línea (sesión de Juan, sin guardar): jornada nueva sin errores, cambio de jornada sin cerrar sesión y carga medida. Sin ver en línea: recuperar pendiente y salida por el pesador.

No aplicado: en la función de verificación de pedidos hay una comprobación de sede duplicada (~0,2 s de ~3,3 s por pedido); quitarla exige redesplegarla y se dejó documentado.

## 3. Datos del cliente

- Dos pantallas táctiles, 1920×1080 y 1600×900, a pantalla completa, casi sin teclado ni ratón. Los choferes usan teléfono.

## 4. Pendientes y hallazgos

1. Corrección menor de un aviso publicada (`f144a03`).
2. **Decisión:** ¿los ajustes de carga se conceden automáticamente por rol de pesador? Hoy exigen concesión por jornada.
3. Sesión al recargar: decidido mantenerla como está.
4. El único vehículo y el único chofer registrados son de prueba y no hay relación chofer–vehículo: registrar los reales antes del lunes.
5. Sin disponibilidad sintética se planifica, pero no se acreditan pesadas ni tickets; las recepciones reales todavía no sirven para acreditar.
6. Roberto y Alexis aún no comprobaron la aplicación con su cuenta.
7. Secreto de Microsoft Entra: vigencia sin comprobar (TI).
8. Sin infraestructura de correo: avisos como recordatorios de calendario (ver `docs/PERMISOS_VIGENCIAS_20261224.md`).
9. Sin definir: anular pesadas de listas cerradas, inventario, homologaciones, pedidos sin sede, transferencias, facturación y condiciones de pago.

## 5. Contexto de trabajo

- Fuente de verdad: GitHub, rama `claude/avz-integrado-20261223` (sin fusionar), `docs/HANDOFF.md`; entrada `docs/ESTADO_20261224.md`.
- Límites: SharePoint y T1 solo lectura; sin inventario productivo ni balanzas físicas; sin escrituras de prueba en jornadas de Roberto; autorización expresa para SQL, publicación y permisos.
- Base con `psql` (archivos en `supabase/candidates/`, con reversión); web con la CLI de Vercel.
- Demostración sin datos reales: pila local con Docker (`scripts/qa/desEvalStack.qa.mjs --fun06 --serve`).

## 6. Cierre: validación final (mandato recibido ~13:05)

- **Dictamen:** sin defectos bloqueantes; no hace falta otra publicación; desarrollo detenido. Versión estable `f144a03`.
- **Probado en local, nuevo:** sin red y respuesta perdida sin duplicar; la copia pendiente no pasa a otra cuenta ni jornada; con acceso retirado no se muestra ni se aplica; un pedido no disponible no se aplica. Salida por el pesador, historial e idempotencia repetidos: correctos.
- **Sin ver en línea:** salida por un pesador (requiere cuenta de Roberto o Alexis), recuperación de pendiente y el texto corregido en pantalla (sí está en el código publicado).
- **Limitación:** la copia pendiente se separa por cuenta y jornada, no por sede.
- **Lunes:** el recorrido completo solo puede hacerlo Roberto, en el 03/12, con tres líneas (18 jabas) en el camión de Ficticio 1. Alexis solo puede el recorrido preoperativo. Sin Roberto no hay ticket ni salida.
- **Importante:** las recepciones reales no acreditan pesadas; operar con datos reales requiere desarrollo nuevo y reglas de inventario, no solo registrar vehículos y recepciones.
- **Decisiones ya tomadas:** se mantiene la sesión sin conservar al recargar; no se toca la comprobación duplicada de P07. **Abierta:** ajustes de carga automáticos por rol de pesador.

## 8. Después del cierre: observaciones de Roberto (PUBLICADO ~14:00, autorizado)

**Versión vigente: `63c19eb`, `dpl_3DXcFtZQVnq4p9RD9so4PAGL74wj`** (reemplaza lo dicho en las secciones 2 y 6; para volver: `f144a03`). Sin SQL ni permisos.

| Frente | Resultado |
| --- | --- |
| PES-14 camiones T2 | Lista permanente de camiones y, encima, detalle de clientes del elegido; tocar un camión no mueve listas |
| PES-15 precarga T1 | Tocar la línea la asigna como origen y precarga. La jaba no viene en las compras T1: solo si hay recepción registrada |
| PES-17 exceso | «Cancelar exceso», plegar, no se arrastra a otro pedido ni camión; carga cerrada explicada |

- Probado en local (`tsc`, 16 pruebas de pantalla, navegador con datos sintéticos; permiso de ruta y destino simulados). En línea solo archivos servidos y pantalla de ingreso.
- **Avisar a Roberto:** en el 03/12, tocar la tabla T1 asigna origen; la disponibilidad sintética es para pesadas sin origen. Solo se puede quitar mientras ese cliente no tenga pesadas.
- No llegó ningún AVZ-PES-16. Codex sigue en pausa.

## 7. Lo que te pedimos

Devuelve como lista lo que esté en tu chat y no en el repositorio: acuerdos con Roberto o Alexis, destinatarios de avisos, responsable del secreto de Entra, fecha de la prueba de balanzas, prioridades de enero y la decisión de arriba si ya está tomada.

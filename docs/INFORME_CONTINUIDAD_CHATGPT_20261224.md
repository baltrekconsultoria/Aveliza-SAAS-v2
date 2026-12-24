Para pegar en el chat orquestador del proyecto (equipo de Data). No contiene secretos ni datos comerciales.

---

# Aveliza Fase 2 — Informe del 24/12 (cierre de la jornada)

## 1. Estado vigente

| Elemento | Valor |
| --- | --- |
| Web | https://avelizafase2.vercel.app · código `f3cdef6` · `dpl_6g8g1i6vMDWaKC8SmfZakK4DwsZd` |
| Para volver atrás | `dpl_3DXcFtZQVnq4p9RD9so4PAGL74wj` (`63c19eb`) · antes de las observaciones de Roberto: `dpl_B83UqKLLaCLqQnWbsv4mtLhHSivA` (`f144a03`) |
| Rama | `claude/avz-integrado-20261223` (sin fusionar). Entrada: `docs/ESTADO_20261224.md` y `docs/HANDOFF.md` |
| Base | Sin cambios desde `20261224180000` |
| Codex | En pausa |

## 2. Novedades desde el cierre de la tarde

Observaciones de Roberto, publicadas en dos entregas autorizadas, solo de web.

| Frente | Qué quedó |
| --- | --- |
| PES-14 camiones T2 | Lista permanente de camiones y, encima, el detalle de clientes del elegido. Tocar un camión no mueve las listas de pesaje |
| PES-15 precarga T1 | Tocar la línea la asigna como origen y precarga producto, ave y densidad. La jaba solo sale si hay recepción registrada: las compras T1 no la traen |
| PES-17 alerta de exceso | «Cancelar exceso», se puede plegar, no se arrastra a otro pedido ni camión, y en carga cerrada se explica |
| PES-18 camiones ausentes | Destino mostraba solo los confirmados. Ahora muestra todos los planificados; los no confirmados dicen «SIN CONFIRMAR», con motivo e «Ir a confirmar», y no reciben pesadas |

No se recibió ningún AVZ-PES-16.

### AVZ-PES-19 (17:17–17:35): candidato listo, sin publicar

- **Causa:** la condición de camión confirmado bloqueaba también la preparación de listas, no solo el pesaje. Los permisos de la jornada 02/12 están vigentes y no explican el fallo.
- **Candidato `f97a817` (solo web):** un cliente de un camión sin confirmar ya se puede poner en una lista, marcada «SIN CONFIRMAR», sin desplazar las de pedidos confirmados. Capturas, agregar, registro, origen y exceso siguen bloqueados.
- **Límite:** las listas se guardan solo en el navegador de cada pantalla; no se comparten ni se guardan en el servidor.
- **Probado en local:** lint, 18 pruebas de pantalla y navegador a 1600×900. Sin ver en línea ni sobre el 02/12 real.
- **Pendiente:** autorizar su publicación. La versión en línea `f3cdef6` sirve para la presentación del lunes si se decide no publicar.

## 3. Qué está probado y qué no

- **Local, datos sintéticos (hasta `f3cdef6`):** lint, 17 pruebas de pantalla y recorridos en navegador a 1600×900 y 1920×1080 (camiones, precarga, exceso, guardado con origen y, sin confirmar → vehículo → confirmar → Pesadas). Para guardar un origen en local se simularon el permiso de ruta y el destino.
- **En línea:** solo archivos servidos idénticos al paquete y pantalla de ingreso sin errores. **Nada de PES-14 a 18 se ha recorrido en línea con sesión.**
- Sin prueba en pantalla táctil física.

## 4. Atención antes del lunes 28/12

1. **Solo hay un vehículo registrado** y cada camión necesita uno distinto: en el 03/12 se puede confirmar solo uno de los tres. Para los tres hay que registrar dos más en «Maestros T2».
2. **Confirmar un camión no se deshace.** En el 03/12 ninguno está confirmado.
3. **La carga del 03/12 cambió:** Ficticio 1 tiene 7 líneas y solo una de 5 jabas. La disponibilidad sintética estaba preparada para líneas de 5, 5 y 8: comprobar qué se puede acreditar antes de la demostración.
4. En Pesadas, una pulsación en la tabla de compras T1 asigna ese origen; la disponibilidad sintética es para pesadas sin origen.
5. Roberto y cualquier usuario deben recargar e iniciar sesión para ver la versión nueva.

## 5. Pendientes y decisiones abiertas

- ¿Los ajustes de carga se conceden automáticamente por el rol de pesador? (hoy exigen concesión por jornada).
- Vehículos, choferes y relación chofer–vehículo reales.
- Acreditar contra recepciones reales no existe: el servidor solo acepta disponibilidad sintética. Requiere desarrollo y reglas de inventario.
- Balanzas físicas sin activar. Vigencia del secreto de Microsoft Entra sin comprobar (TI).
- Sin definir: anular pesadas de listas cerradas, inventario, homologaciones, pedidos sin sede, transferencias, facturación y condiciones de pago.

## 6. Límites que siguen vigentes

SharePoint y T1 solo lectura; sin inventario productivo ni balanzas físicas; sin escrituras de prueba en jornadas de Roberto; autorización expresa para SQL, publicación y permisos.

## 7. Lo que te pedimos

Devuelve como lista lo que esté en tu chat y no en el repositorio: acuerdos con Roberto o Alexis, responsable de registrar los dos vehículos, destinatarios de avisos, responsable del secreto de Entra, fecha de la prueba de balanzas, prioridades de enero y la decisión sobre los ajustes de carga si ya está tomada.

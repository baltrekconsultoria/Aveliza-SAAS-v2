# F2-MONDAY-01A — QA handoff

## Objetivo y alcance

Trazabilidad QA ahora muestra una proyección de solo lectura de la evidencia HMI asociada a tickets durante la sesión. No modifica la entrega FEEDBACK01 ni sus contratos.

La proyección muestra el ticket, su posición y estado, fechas, totales y cada snapshot asociado: `captureId`, balanza, pesos, jabas, aves, fecha, producto y envase. Los valores no seleccionados se conservan como tales.

## Flujo QA manual

1. Abra **Pesaje HMI**, cree un ticket y capture una o más pesadas.
2. Abra **Trazabilidad QA** y revise **Evidencia de pesaje HMI**.
3. Vuelva al HMI, asocie otra captura o cierre el ticket; regrese a Trazabilidad para comprobar la actualización.
4. Cree un lote o cargue el ejemplo sintético; cambie de pestaña y vuelva: la demostración sigue disponible.
5. Use **Reiniciar** y confirme que solo se limpia la demostración sintética, no los tickets ni sus capturas HMI.
6. Refresque el navegador y compruebe que tanto los datos efímeros HMI como la demo se limpian.

## Límites e independencia

Los tickets HMI compartidos con Preview almacenan snapshots inmutables. La demostración de lote/ticket/procedencia sigue siendo un dominio sintético independiente. No se crean `id_lote`, procedencia, origen, destino, `id_pesada_origen`, stock, inventario ni merma desde evidencia HMI. `captureId` se muestra como referencia de captura, no como identidad operativa.

## Resultados automatizados

Se añadieron `qa:warehouse-t2-hmi-evidence-projection` y `qa:warehouse-t2-traceability-integration`. Cubren tickets abiertos/cerrados, una o varias capturas, tickets independientes, totales, snapshots inmutables, identidad nula, aislamiento, reset de demo y estado elevado entre pestañas. Ambas pasaron fuera del sandbox, igual que las regresiones de tickets, HMI, simulador, movimientos, trazabilidad y navegación transversal. `npm run lint` y `npm run build` también pasaron.

## Riesgos, evidencia pendiente y rollback

La evidencia pendiente es el flujo manual anterior. Al inicio, el sandbox impidió iniciar `tsx` con `uv_os_get_passwd: ENOMEM`, pero la ejecución aprobada fuera del sandbox sí completó las suites. La proyección es efímera y de lectura; no hay escritura externa. Rollback: descartar únicamente los archivos de este incremento y volver al checkpoint `4acc5cc1bdd4dbad2ff5731b84efb2d4e9482102` mediante el proceso Git aprobado del equipo (no realizado aquí).

## Siguiente incremento posible

Definir un contrato operativo validado para lote/procedencia antes de habilitar cualquier conversión explícita y auditada desde HMI. No se debe inferir desde estos snapshots.

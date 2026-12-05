# F2-LIVE.25 — primer checkpoint

Base 5ada2cbc07301c992092ff6db1dd73fdcfd63b44, CI 47530449491 aprobado. La versión publicada sigue siendo 4b32538.

En la demo aislada se sustituyó la mutación de la carga de origen por `adjustSyntheticLoad` y `projectSyntheticPlanning` de Data. Los eventos conservan guía, importe anterior y ajustado, diferencia, actor, fecha, motivo y revisión; la vista usa una copia proyectada. Tipo de jaba permanece independiente. Recepción, stock y cobertura de abastecimiento no se deducen del ajuste. La sustitución de producto queda pendiente de contrato.

Se incorporaron los comandos sintéticos de revisiones y cálculo de recursos de Data y sus pruebas. La interfaz permite guardar y consultar instantáneas explícitas en memoria, con distribuciones y asignaciones. No se registra automáticamente cada cambio y no existe persistencia ni autorización real. La demo vincula explícitamente sus distribuciones a una única línea de ruta ficticia, valida el límite de carga y muestra saldo de planificación de esa fixture; no acredita saldo físico ni correspondencias reales. La redistribución entre proveedores sigue pendiente en interfaz.

`src/f2Live/operationalContracts.ts` define un punto de integración deshabilitado para compras y programación. No configura endpoints ni importa fixtures. Sus tipos son preparatorios, no un contrato backend certificado. Data confirma que compras v2 no está instalada ni cuenta con autorización vigente; M/H conectado sigue bloqueado.

Pruebas focalizadas: 40 pruebas del modelo y comandos sintéticos, adaptador local, TypeScript focalizado, compilación de demo y recorrido de navegador 1366 × 768 y 1920 × 1080. El recorrido mantiene 30/25/5/15+10/8+4 y guarda dos revisiones. No se demuestra persistencia, concurrencia real, expiración o revocación conectadas.

La asignación sintética por pedido completo o zona A de ejemplo agrupa las distribuciones pendientes y falla sin aplicar parcialmente el lote si alguna no es válida. En esta fixture todas las distribuciones pertenecen a la zona A; no existe correspondencia de zonas reales. La revisión se comprueba en memoria, sin garantía de concurrencia server-side. Pesadas muestra programado, lecturas originales y diferencia: un valor negativo es pendiente provisional, no faltante definitivo; el exceso requiere revisión. No existe cierre de lista acreditado. La anulación conserva lectura y motivo, sin liberar saldo ni calcular cantidad conciliada.

Pendientes: historial automático por cambio y resolución de conflictos server-side; enlaces compra/ruta/tráiler acreditados; equivalencias y saldo planificado vinculados a distribución; selección por zonas reales; alertas de faltante de pesada y conciliación; adaptación completa R4a/R4b; contratos conectados y regresiones correspondientes. La demo muestra el tráiler solo como ejemplo. No se modificaron servicios ni se publicó.

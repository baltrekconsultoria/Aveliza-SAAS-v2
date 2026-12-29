# F2-LIVE.22 — cuatro vistas y demostración local

Fecha de referencia: 04/12/2026. Base publicada: 4b32538; este incremento es una candidata de desarrollo y no está desplegado.

## Comparación funcional

| Vista | Referencia y capacidad conservada | Cambio de esta candidata | Pendiente |
| --- | --- | --- | --- |
| Compras | NET-09: compras consolidadas y detalle de rutas, cada uno con su alcance. | Entrada propia, jornada y lecturas existentes; señala guía, vínculo con vehículo/tráiler, jaba, ajuste y recepción no acreditados. | Visual de guía por carga y ajuste conectado; origen de guía, relación compra–ruta–tráiler, granularidad de jaba, recepción y permisos. |
| Grilla | R1/R2: filas por zona/cliente y proveedor/producto en columnas. | Grilla de demanda por pedido y línea, columnas visuales por rótulo, unidad y componentes originales; distribución deshabilitada. | Agrupación por zona/hora acreditadas, edición de distribución, acumulados y entrega a Asignación sin redigitar. Los rótulos no constituyen una relación entre identidades. |
| Asignación | R3/NET-08: cuatro paneles, selección, arrastre, parcial, traslado, edición y orden de evaluación. | Se conserva el tablero y se separa su entrada; asignación por zona aparece deshabilitada. | Recibir la distribución, asignar bloques por zona, liberar saldo y distinguir prioridades de zona, salida de camiones y atención por camión. Capacidad no acreditada. |
| Pesadas | R4a/R4b: tres balanzas, origen, pedido activo y ejecución. El HMI actual conserva simulación y ticket en memoria. | Se conserva el HMI y su pantalla completa. La demo registra dos capturas ficticias ligadas a asignaciones. | Adaptar disposición a R4a/R4b, recibir la distribución/origen, y definir las siete listas, marcas amarillas, origen almacén, hardware y eventos reales. |

La matriz de despacho existente sigue representando asignaciones de evaluación; no se presenta como la nueva distribución de Grilla. Las pantallas conectadas no incorporan el modelo ni las cifras sintéticas.

## Demostración sintética separada

El perfil local f2-live22-demo.html usa un adaptador en src/f2Live22Demo y el validador de Data evaluation-model.mjs, copiado con sus pruebas. No importa Auth, Supabase, pedidos ni compras reales. La auditoría del perfil conectado rechaza módulos de f2Live22Demo.

El caso parte de guía ficticia de 30 y demanda ficticia de 30. En Compras se introduce ajuste de 25 y tipo de jaba de ejemplo; Grilla distribuye 25 y deja 5 pendientes; Asignación reparte 15 y 10; Pesadas registra capturas manuales simuladas separadas de 8 y 4. El ajuste no certifica recepción ni disponibilidad; asignar o pesar no implica cargar o despachar.

Como precauciones de la demostración se rechaza una sustitución no acreditada y se bloquean cambios posteriores a una pesada. El adaptador también impide que una captura de evaluación supere su asignación, conforme al control anterior del HMI; el evaluador de Data conserva la capacidad de mostrar discrepancias. Estas restricciones no certifican reglas productivas.

Para abrirla desde el directorio del candidato:

    node node_modules/vite/bin/vite.js build --config vite.f2-live22-demo.config.ts
    node node_modules/vite/bin/vite.js preview --config vite.f2-live22-demo.config.ts --host 127.0.0.1 --port 4174 --strictPort

Abrir http://127.0.0.1:4174/f2-live22-demo.html. Los cambios se pierden al recargar; no son persistencia comercial.

## Contratos y decisiones pendientes

- Data: fuente de guía, identidad/versiones y vínculo autorizado de línea de compra–ruta–vehículo/tráiler; ajuste operativo y tipo de jaba. La RPC consolidada existente estaba limitada a Juan, seis pares del 02/12 y vencimiento 04/12 a las 18:00 Perú; renovar únicamente los grants no cambia ese límite.
- Data y Funcional: modelo de distribución por pedido/línea/componente/proveedor/producto y versión, sin sustituir demanda; correspondencia de catálogo, zona, unidad y densidad cuando aplique. La propuesta M/H no está certificada ni habilitada.
- Funcional: evento y responsable de recepción; sustituciones y límites; tratamiento de cambios después de asignar o pesar; secuencias y significado de listas y marcas del HMI.
- TI/Data: alcance individual, caducidad y revocación de lecturas y eventuales escrituras; persistencia, concurrencia, auditoría y recuperación. No utilizar reservas P06 como stock derivado de una compra prevista.

No se han modificado Supabase, SharePoint, PERSIST-07, permisos ni Vercel. La versión publicada y su deployment se conservan.
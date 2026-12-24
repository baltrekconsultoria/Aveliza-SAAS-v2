# Traspaso de balanzas físicas (para Alexis)

**Estado:** preparado en código y probado con conector simulado. **Sin activar, sin publicar con la opción física y sin prueba con hardware.**
Referencias: [prueba breve y vuelta atrás](F2_BALANZA_FISICA_PRUEBA.md) · [contrato verificado en la PC de Avicola5](WAREHOUSE_T2_HW01_LOCAL_TCP_QA.md).

## Componentes

| Pieza | Ubicación |
| --- | --- |
| Panel en Pesadas | `src/f2Live/PhysicalScalePanel.tsx` |
| Lectura TCP de solo lectura (HW01) | `src/features/warehouseT2/LocalTcpReadonlyScaleProvider.ts` |
| Captura supervisada (HW02) | `src/features/warehouseT2/hardwareQaTrial.ts` |
| Diagnóstico del conector | `tools/hardware-connector/hw05b/Leer-Estado-HW05B.ps1` |
| Servidor | `supabase/candidates/20261215240000_f2_evaluation_physical_capture_and_bambues.sql` (instalado; `hardware_scope` sin habilitaciones) |
| Compilación de diagnóstico | `npm run qa:warehouse-t2-local-tcp-hardware`, `npm run build:qa-hardware` |
| Conector local | `lector_integral.cjs` — **no está en este repositorio** (se entregó como ZIP; lo custodia TI) |

## Protocolo

| Balanza | Puerto serie | TCP |
| --- | --- | --- |
| BAL-01 | COM5 | 5003 |
| BAL-02 | COM3 | 5005 |
| BAL-03 | COM13 | 5013 |

Conector local: `http://127.0.0.1:18768/api/pesos`, consultado por el navegador en la misma PC. No exponerlo a la red.

## Variable

`VITE_F2_PHYSICAL_SCALE` (de compilación). Sin ella no hay panel ni permiso de conexión local en la CSP.

## Arranque de una prueba

1. TI permite el origen `https://avelizafase2.vercel.app` en el conector instalado (HW03 solo admite el sitio QA anterior).
2. Publicar con `VITE_F2_PHYSICAL_SCALE=1` (autorización expresa).
3. Habilitar al operador en `f2_eval_private.hardware_scope` para la jornada de prueba (autorización expresa).
4. Arrancar Avicola5 y el conector; seguir los pasos de la [prueba breve](F2_BALANZA_FISICA_PRUEBA.md).

## Simulado frente a físico

| | Simulado | Físico |
| --- | --- | --- |
| Activación | Casilla «Balanzas simuladas» | Compilación + habilitación por operador |
| Marca en la pesada | Simulada | «PESADA FÍSICA», con lecturas, hora y dispersión |
| Estabilidad | No aplica | **No verificada** (umbral de ensayo: 6 lecturas, 4 s, 0,2 kg) |

## Pendiente

Versión del conector instalado, permiso de origen, navegador y políticas de red local en esa PC, criterio real de estabilidad, reconexión e instalación del conector.

# F2-UI-FIX04 — QA visual

## Alcance aplicado

- Selector de envases: disponible con fondo claro, texto oscuro, borde, hover y foco; seleccionado en cian oscuro con texto blanco, `aria-pressed` y prefijo textual «Seleccionado»; deshabilitado con superficie y texto diferenciados. El indicador `ENVASE QA` queda sobre cian muy claro con texto oscuro.
- Trazabilidad QA: superficie principal, evidencia HMI, formularios, estados vacíos, tarjetas e historial en tema claro. La evidencia HMI continúa separada de la demostración sintética y mantiene la advertencia de que no es trazabilidad operativa de lotes.
- Hoja de despacho QA: las superficies, bordes y textos claros se definen directamente en `WarehouseT2DispatchSheet.tsx`; conserva teclado M/H, orden manual, edición local, totales, validaciones y el delta de ejemplo `-2`.
- Barra QA: estado inicial expandido y estado compacto local, sin persistencia. Ambos mantienen señalización QA y cierre de sesión. El botón semántico expone `aria-expanded`, etiqueta contextual, foco visible y altura táctil.

## Resoluciones objetivo y revisión manual

Objetivo: 1920×1080 y 1600×900, con barra expandida y compacta, para Pesaje HMI, Trazabilidad QA y Hoja de despacho QA. La revisión de navegador sigue pendiente para verificar el flujo y el viewport real en la máquina local.

## Corrección CSS

- Causa raíz: `WarehouseT2PreviewPage.tsx` usaba selectores arbitrarios Tailwind sobre clases hexadecimales de descendientes, por ejemplo `[&_.bg-\[#020617\]]`. El parser CSS interpretó los cierres de escape de esos selectores como hashes inválidos y Vite emitió seis advertencias `Unexpected token Hash`.
- Corrección: se eliminaron los selectores generales de la pestaña y las clases se aplicaron directamente en los elementos de la hoja. También se quitaron las reglas correctivas heredadas del contenedor de trazabilidad y sus superficies claras se declaran en cada panel, tarjeta, aviso y estado vacío.

## Pruebas ejecutadas

- PASS: `npm run lint`.
- PASS: `git diff --check`.
- `npm run build`: bloqueado por el sandbox al resolver `vite.config.ts` (`Cannot read directory ../../../../../..: Access is denied`). La ejecución no emitió `Unexpected token Hash`; queda pendiente repetirla desde la terminal local sin esa restricción para acreditar formalmente cero advertencias CSS.

## Checklist manual pendiente

- Confirmar contraste y foco de envases disponible, seleccionado y deshabilitado.
- Alternar la barra QA y comprobar que no tapa controles inferiores.
- Recorrer Trazabilidad con evidencia vacía, cargada y un mensaje de validación.
- Confirmar tabla, advertencia ámbar y delta `-2` de Despacho en ambas resoluciones.

## Riesgos restantes

No hay modificación funcional, de autenticación ni persistencia. Falta evidencia de navegador para declarar PASS visual; comprobar localmente que no haya doble scroll ni solapamiento según el navegador y escala del sistema. Falta además repetir el build local fuera del sandbox para registrar la salida completa sin advertencias CSS.

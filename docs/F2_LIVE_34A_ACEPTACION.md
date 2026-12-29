# F2-LIVE.34A — aceptación local de evaluación

Solo para la demo sintética: datos ficticios, sin recepción, stock, tickets comerciales ni despacho real. Requiere dependencias del proyecto ya instaladas. Desde el worktree ejecutar `npm exec vite -- --config vite.f2-live22-demo.config.ts --host 127.0.0.1` y abrir la ruta `/f2-live22-demo.html` indicada por Vite.

1. Abrir **Controles de evaluación simulados** y marcar **Permiso simulado**. En Compras, confirmar presencia simulada de 25 jabas para la ruta de ejemplo.
2. En **Grilla de Ventas**, incorporar un segundo pedido ficticio. Distribuir 15 jabas al primero y 10 al segundo.
3. En **Asignación de Pedidos**, asignar las 15 del primero al camión A y las 10 del segundo al camión B.
4. En **Pesadas**, seleccionar la asignación del camión A, introducir 8 jabas y tara de ejemplo, y capturar una lectura estable simulada. Entrar en Modo Pesaje: el HMI debe ocupar la pantalla y la advertencia de simulación seguir visible.
5. Volver a Grilla. En **Conciliación de evaluación**, seleccionar la asignación sin pesada del camión B, introducir capacidad de ejemplo 20, reducir 3 jabas y añadir un motivo. Comprobar déficit 5→2 y que las 8 pesadas siguen registradas.
6. Mantener la misma capacidad y reducir otras 2 jabas de la misma asignación. Comprobar déficit 2→0, revisión nueva y conflicto abierto. Entrar nuevamente en Modo Pesaje: debe verse una alerta compacta, sin el panel general de cobertura.
7. Intentar conciliar la asignación ya pesada: debe rechazarse. El cierre del conflicto y la recuperación de capacidad siguen pendientes de revisión; no se restauran asignaciones.

Las pruebas de navegador verifican también la anchura, altura y posición del HMI, ausencia de scroll general y presencia visible de balanzas en 1366×768 y 1920×1080. Las capturas sintéticas están en `dist/f2-live34a-evidence-complete`. No constituyen aceptación conectada ni certifican hardware o permisos reales.

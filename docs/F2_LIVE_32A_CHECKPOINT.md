# F2-LIVE.32A — conciliación funcional acotada

06/12/2026. Base local `fcf16892ed8b997f51412415d0341fa350cce1df`. Sin cambios de servicios, instalación ni publicación. Versión estable comunicada `4b32538`.

## Propuesta y evidencia

`labs/f2-live32a-conciliation` ensaya en memoria, con un recurso y una unidad ficticios, reducciones progresivas que preservan pesadas e historial y no agravan el déficit. El cálculo distingue programado, asignado, pesado y pendiente. El conflicto continúa incluso con déficit cero o capacidad recuperada; la operación solo se habilita con una condición explícita de simulación. No equivale a autorización real. Cinco pruebas Node pasaron.

El fixture SQL F32 conserva ahora el conflicto existente al recuperar capacidad; QA38 en el clúster propio 58491 pasó igualdad y recuperación por encima de compromisos, bloqueo de cambios, recurso independiente e historial. El fixture no implementa conciliación SQL ni cierre. El bypass directo a F31 continúa bloqueando instalación; QA34/35 pertenecen a la versión previa y no certifican las nuevas líneas. No se repitieron carreras en este incremento.

## Revisión de las cuatro vistas

En la demo sintética, el resumen común muestra guía, ajuste, demanda, distribución, faltante, asignación y pesadas simuladas; Grilla muestra faltante por demanda, Asignación saldo para asignar y Pesadas las capturas. Ninguna vista consume la nueva propuesta ni muestra aún su conflicto o pendiente por recurso. En el perfil conectado, Compras distingue previsión y recepción no acreditada; Grilla indica que distribución y faltantes no pueden calcularse sin fuente. Asignación y Pesadas conservan operaciones de evaluación en sesión, pero no reciben un conflicto acreditado de capacidad. No debe mostrarse el modelo sintético como dato real.

## Pendiente para Data y Roberto

Decidir reglas de modificación de asignaciones tras pesadas, prioridades, permisos, conciliación parcial, confirmación y cierre. Acordar versión/procedencia y orden de observaciones, recursos/unidades, idempotencia y cambios simultáneos. La reducción de ejemplo bajo asignaciones ya pesadas es solo una hipótesis conservadora y no habilita operaciones reales. Faltan integración en el modelo compartido y las cuatro vistas, prueba visual de conflicto y autorización server-side, JWT/RLS, reconciliación real, controles de privilegios y pruebas integradas. Mantener componentes no certificados bloqueados.

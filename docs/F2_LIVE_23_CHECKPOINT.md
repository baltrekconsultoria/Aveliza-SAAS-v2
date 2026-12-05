# F2-LIVE.23 — continuidad sintética

Base: 887d3e8926eaa0fa19b211f067a236878bfa6c9d. La versión publicada continúa en 4b32538; este incremento no se ha desplegado.

La demo aislada consume el DTO sintético `aveliza.distribution.v1` compartido con Data. Se conservan demanda, distribución, asignación, secuencias y pesadas como conceptos separados, con revisión de snapshot. El tablero reutiliza presentación R7 y detección de destino táctil; permite parciales, liberación, traslado y ordenar prioridad de zonas y salida. La secuencia de atención se representa por camión; su prueba con varias órdenes reales queda pendiente.

El HMI existente se reutiliza con tres balanzas simuladas, origen ficticio y tickets en memoria. Una lectura superior a lo asignado se conserva como incidencia de evaluación y requiere revisión: no acredita carga ni despacho. La demo bloquea provisionalmente cambios de programación después de una pesada. El perfil conectado no habilita esa opción y conserva su límite anterior; no se modifica ninguna fuente ni operación comercial.

Validación local: 27 pruebas del evaluador de Data, prueba del adaptador y TypeScript focalizado. El recorrido sintético y el enfoque del HMI se verificaron en navegador a 1366 × 768 y 1920 × 1080; incluye arrastre táctil, liberación, traslado, secuencias y discrepancia. La regresión conectada aislada a 1366 × 768 comprueba que una cantidad superior a la asignación sigue rechazada. Estas pruebas no acreditan permisos, persistencia ni concurrencia productiva.

Pendiente: contrato conectado certificado, varias órdenes por camión, fidelidad R4a/R4b, reglas de anulación/corrección y autorizaciones; T1 y sus concesiones anteriores vencieron. Los bloqueos de la demo son precauciones de evaluación, no decisiones productivas. La siguiente fase puede desarrollar estados y flujos sintéticos coordinados con Data, sin instalar servicios ni publicar.

# F2-HW-02 — Ensayo supervisado (no operativo)

## Objetivo y alcance
Continuación aislada de F2-HW-01 basada en la rama `feat/phase2-hw01-local-tcp-readonly-qa`.
La prueba física de la versión anterior demostró visualización y fallo seguro al detener el conector, **no** certificó estabilidad metrológica. F2-HW-02 añade solamente una práctica controlada de UX en QA. Los botones **Capturar** existentes permanecen deshabilitados para `source=hardware`; no se crean tickets ni se altera Supabase.

## Incertidumbre técnica
Manuales de variantes LP7510 muestran posibles señales seriales `ST` / `US` / `OL` en determinados modos de salida. Sin embargo, **el modelo y configuración exactos de las unidades E. Accura instaladas no están confirmados** y el puente Java observado retransmite solo números. No puede deducirse `ST` a partir de una serie de pesos iguales. No enviar comandos ni modificar C18/C19 o calibración sin inspección de fabricante y coordinación con el operador.

## Ensayo no operativo
1. Aveliza sigue consultando el conector `http://127.0.0.1:18768/api/pesos`, con la validación de datos original.
2. Cada balanza muestra `stable=false`; la captura real de HMI continúa bloqueada.
3. Una nueva sección **Ensayo de captura QA (NO OPERATIVO)** observa 6 mensajes distintos durante al menos 4 s, sin saltos mayores de 2 s y con dispersión máxima provisional de 0.2 kg. Estas cifras son **únicamente umbrales de prueba UX, no condiciones de aprobación para pesar**.
4. El operador debe observar el indicador físico y marcar manualmente una casilla por balanza.
5. Al pulsar **Ensayar captura (no guarda)** se compara la misma lectura visible con la última lectura proporcionada por `ScaleProvider`. El intento falla si peso o timestamp cambian, la lectura vence o la confirmación falta.
6. El éxito crea una constancia temporal en la memoria React de esta vista: balanza, peso, sello horario, cantidad de observaciones, dispersión y confirmación visual. **No es `WarehouseT2PreviewCapture`**. No se comunica a módulos operativos ni a almacenamiento.
7. El botón se bloquea por balanza después de un ensayo y solo se rearma tras 3 lecturas diferentes con peso cercano a cero (≤0.1 kg). Cerrar la conexión no rearma.
8. Al recargar o abandonar Pesaje HMI desaparecen las constancias. Ninguna de estas medidas evita que un usuario malicioso manipule su navegador: QA y no evidencia auditada.

## Pruebas requeridas
- TypeScript y pruebas puras F2-HW-01 + F2-HW-02
- Sin cambios de captura en simulador
- Build QA sintético preservando aislamiento
- Build QA hardware separado y sin Supabase/SharePoint
- En cliente: seis lecturas con carga fija, prueba de cambio de peso, confirmación manual, ensayo, intento duplicado, descarga a cero, y desconexión con `Ctrl + C`.

## Despliegue exclusivo QA
Compilar `npm run build:qa-hardware` (base `/qa-hardware/`). Extraer **contenido** del ZIP en `public_html/qa-hardware/` del dominio QA, realizando antes copia de seguridad de la versión F2-HW-01. No sobrescribir `public_html/index.html` ni directorios de producción. Abrir desde la PC Windows 11 que tiene instalado Avicola5 y el conector. No abrir más de una instancia del conector; no se incluyen controladores ni acceso COM.

## Criterios pendientes para uso real
- Identificar protocolo RS232 exacto y estado de estabilidad certificado por el indicador (o proceso validado formalmente por cliente).
- Revisar seguridad, autenticación y despliegue del conector local.
- Definir trazabilidad operativa con identificadores de producto, orden, operador, idempotencia duradera, auditoría y persistencia.
- Probar cambios de red, carga e interrupciones en sesiones largas.

**STOP:** F2-HW-02 NO habilita operaciones productivas ni pesajes legales o comerciales.

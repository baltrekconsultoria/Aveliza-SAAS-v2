# HW04 — En backlog por decisión del proyecto (2026-11-19)

**Decisión:** posponer el trabajo de recuperación de estado de estabilidad `ST/US/OL` del indicador E. Accura 7510. La lectura numérica en Aveliza coincide visualmente con la indicación física durante pruebas controladas, y es suficiente para continuar con diagnóstico y endurecimiento del conector **en QA**, no para certificar pesajes.

## Hechos respaldados
- La trama numérica que el puente Java retransmite coincide con el peso mostrado en las pruebas de campo.
- El hash `b45531d8493b68ecb187acf4c8ff114c65f5dca40f43c1b61219b0c50593c450` confirma que el JAR del disco contiene el parser Java auditado.
- `SerialEndpoint$1.extractNumeric` descarta todo salvo dígitos y punto. Por tanto pierde signo negativo, estados de estabilidad, unidad y bruto/neto; el vídeo no permitió identificar un testigo de estabilidad.
- La API QA establece `estabilidadVerificada=false`; el HMI físico no habilita Capturar; los ensayos HW02 son efímeros y no operativos.

## Riesgos aplazados (NO resueltos)
1. Ausencia de evidencia confiable `ST/US/OL` para cada medición.
2. Posible alteración de signo negativo o formato de trama durante filtrado Java.
3. Sin garantía de peso bruto/neto, sobrecarga y estados metrológicos.
4. El piloto no sustituye validación comercial, de calibración ni de proceso.

## Condiciones para reabrir
- Antes de **capturas físicas productivas**, persistencia de pesajes reales o reportes operativos basados en ese origen; o si aparecen inconsistencias.
- Recibir documentación del fabricante sobre el protocolo RS-232 y la configuración instalada, o nueva evidencia de tramas antes del filtrado Java mediante procedimiento autorizado y reversible.
- Resolver contrato con calidad de dato, signo, identidad de balanza, timestamp, estabilidad y duplicados.
- Aprobación expresa del responsable funcional y del cliente.

**Decisión de seguridad:** se permite avanzar con HW05 (monitorización, diagnóstico, endurecimiento del conector) sin cambiar el bloqueo operativo ni introducir `stable=true`.

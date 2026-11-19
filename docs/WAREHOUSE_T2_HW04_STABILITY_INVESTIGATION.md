# F2-HW-04 | Investigación del estado de estabilidad de balanzas E. Accura 7510

**Estado:** Confirmado por SHA-256 que el JAR del disco del cliente contiene la misma clase de parser Java auditada; pendiente evidencia del modelo/protocolo RS-232 del indicador y confirmación del runtime en memoria. **NO AUTORIZA capturas reales.**
**Base de trabajo:** HW03 `4dd3e68515be5cf7561579701a501ebb5f371030`.
**Alcance:** solo documentación y técnicas de observación sin escritura. No se cambia Avicola5, COM, RS232, configuración C18/C19, calibración, Supabase, Hostinger ni el Programador de tareas.

## 1. Hechos confirmados en planta
- Windows 11 Pro, cuenta `USER`; Avicola5 Java `Avicola5_TouchScreen.jar`; conector `Aveliza-HW03-QA-Conector` inicia con el inicio de sesión.
- COM5 / 5003 / BAL-01, COM3 / 5005 / BAL-02, COM13 / 5013 / BAL-03.
- Indicador fotografiado: etiqueta trasera `Weighing Indicator Type: 7510`; el cliente lo identifica como E. Accura. Plataformas de 500 kg.
- El puente TCP Avicola5 distribuye líneas numéricas; se observaron `93.4`, `93.8`, `25.0`, y lecturas dinámicas con las tres balanzas. No se observó `ST`, `US`, `OL` ni identificador de gross/net en el payload TCP entregado.
- Proveedor actual `src/features/warehouseT2/LocalTcpReadonlyScaleProvider.ts` exige `estabilidadVerificada === false` y siempre mapea `stable: false`. HMI `WarehouseT2WeighingHmi.tsx` mantiene Capturar deshabilitado en modo hardware. HW02 usa observación de variación + confirmación humana únicamente para *ensayo efímero*, sin efecto metrológico.

## 2. Hipótesis de protocolo (NO confirmado en equipos del cliente)
Manuales publicados de indicadores **LP7510** describen formato serial con `S1=ST/US/OL`, `S2=GS/NT`, signo, peso y unidad, y diversos modos de salida. Fuentes:
- Manual técnico LP7510: https://www.nbosen.cn/upload/file/2021050511172686429.pdf
- Manual variante AWI LP7510: https://manualzz.com/doc/7237269/awi-lp7510-weighing-indicator-user-manual
ATENCION: los manuales difieren en numeración/valores de `C18`. El indicador físico es **tipo 7510**, y la identidad exacta LP7510, firmware, fabricante y modalidad serial no están demostradas. Nunca deducir configuración real de esos manuales ni enviar comandos `T/Z/R/P`.

## 3. Árbol de hipótesis
H1: el 7510 emite un marco con estado y el Java `SerialEndpoint` elimina los campos antes de transmitir solo número. **Confirmado el filtrado Java; sigue sin demostrarse que el indicador transmita estado**.
H2: el 7510 emite solo número por un modo de salida distinto, aunque soporta estados en otra configuración.
H3: los tres equipos son una variante/firma diferente sin el protocolo de manual LP7510.
H4: la estabilidad solo se muestra como LED en panel físico y no está disponible en la interfaz serial configurada.
El descarte de caracteres no numéricos en Java está confirmado mediante auditoría offline de clases; las hipótesis sobre el formato RS232 de entrada siguen abiertas. No usar variación acotada como sustituto silencioso de `ST`. Ver `docs/WAREHOUSE_T2_HW04_JAVA_BYTECODE_AUDIT.md`.

## 4. Plan de evidencia sin intervenir la planta
**A. Identificación externa:** reunir fotos legibles de etiqueta de cada indicador (fabricante/modelo/revisión) y, sin acceder a parámetros, un video corto del display mientras el operador coloca y retira una carga de prueba. Confirmar si hay indicador luminoso o icono de estabilidad y cuál es su secuencia.
**B. Documentación del proveedor:** pedir manual exacto del indicador instalado y especificación del protocolo configurado, formato de las tramas y señales de estado, incluyendo información de capacidad, división y calibración aplicable.
**C. Análisis offline del puente existente: COMPLETADO para las clases autorizadas.** `SerialEndpoint$1.extractNumeric` elimina explícitamente cualquier carácter diferente de dígitos y punto decimal: elimina estados ST/US/OL, bruto/neto y también el signo negativo. El servidor TCP agrega clientes y no se observó remoción de los desconectados. Falta comprobar si esos bytecodes corresponden exactamente al JAR cargado actualmente. Auditoría detallada: `docs/WAREHOUSE_T2_HW04_JAVA_BYTECODE_AUDIT.md`. No compartir configuraciones con contraseñas ni dumps de toda la app sin revisar.
**D. Correlación de campo:** registrar hora, pantalla física, LED de estabilidad y valores recibidos en Aveliza con tres casos por balanza: vacío / carga constante / carga en movimiento. No enviar comandos, abrir COM en paralelo, desconectar equipos ni cambiar modo de salida.
**E. Decisión técnica:** si se recupera estado explícito verificable en el flujo **sin afectar Avicola5**, diseñar el adaptador; si no, elevar elección funcional al cliente: piloto asistido sin validez metrológica vs. adaptación oficial de hardware/puente bajo ventana controlada y con técnico del fabricante.

## 5. Matriz de evidencias necesaria
| Evidencia | Origen | Estado | Acción |
|---|---|---|---|
| Identificación Type 7510 y RS232 | Fotos | Confirmada parcialmente | Confirmar marca/firmware exactos |
| Trama TCP numeric-only | Pruebas locales reales | Confirmada | No implica trama RS232 original |
| Firmware y C18 real | Fabricante o técnico | Desconocido | Consultar sin modificar |
| ST/US/OL RS232 disponible | Manual variante LP7510 | Hipótesis | Demostrar coincidencia con equipo |
| LED/símbolo estable en indicador | Operador | Pendiente | Video/test visual |
| Transformación en Java a TCP | Clases Java offline y JAR en PC | Confirmada por SHA-256 en el JAR del disco | Descarta estados y signo; runtime en memoria y señal RS-232 original no demostrados |
| Unidades, gross/net y overload reales | Trama cruda | Pendiente | No inferir |

## 6. Contrato futuro (propuesta; no implementado)
No sobrescribir `stable: boolean` sin origen confiable. Contrato candidato:
```ts
type ScaleStability = "STABLE" | "UNSTABLE" | "OVERLOAD" | "UNKNOWN";
type StabilityEvidence = "INDICATOR_SERIAL" | "HUMAN_VISUAL" | "OBSERVED_VARIANCE" | "NONE";
type HardwareReadingV2 = {
  scaleId: "BAL-01" | "BAL-02" | "BAL-03";
  weightKg: number | null;
  readingSequence: number;
  measuredAt: string;
  receivedAt: string;
  stability: ScaleStability;
  stabilityEvidence: StabilityEvidence;
  grossNet: "GROSS" | "NET" | "UNKNOWN";
  unit: "kg";
  connectionState: "ONLINE" | "STALE" | "OFFLINE";
};
```
Para un `weightKg` numérico aislado: `stability=UNKNOWN`, `stabilityEvidence=NONE`, `grossNet=UNKNOWN`. Solo `ST` trazable y validado puede ofrecer evidencia `INDICATOR_SERIAL`, sujeto a validación metrológica y funcional. Una casilla humana no cambia el estado serial.

## 7. Stop gates
- NO usar lectura estable temporal para habilitar Capturar productivo.
- NO hacer modificaciones a C18/C19, calibración, reloj, filtros, baudrate ni cableado.
- NO acceder en paralelo a COM; Avicola5 tiene la conexión de serie vigente.
- NO enviar comandos por RS232/TCP, incluidos `T`, `Z`, `P` y `R`.
- NO registrar pesos operativos en Supabase.
- No hay GO a HW06 hasta resolver estabilidad y requisitos de aceptación con el responsable funcional.

## 8. Criterios de salida HW04
1. Identidad del modelo/firmware confirmada con el fabricante o técnico.
2. Especificación serial y evidencia del formato configurado documentadas.
3. Se determina con evidencia si se puede recuperar estado ST/US/OL sin alterar Avicola5.
4. Se aprueba por el cliente el origen válido de estabilidad y reglas de captura.
5. Pruebas aisladas automatizadas para un futuro parser en base a tramas **reales, anonimizadas y autorizadas**; 0 escrituras al hardware.

## 9. Evidencia fotográfica adicional — 19 de noviembre de 2026

El cliente remitió una captura de la web QA `/qa-hardware/` y una foto del indicador de peso en la misma comunicación.

**Observado (no inferido):**
- La web muestra `BAL-01 = 20.0 kg`, `BAL-02 = 20.0 kg`, `BAL-03 = 20.1 kg`. Encabezado visible: `F2-HW-01 · QA HARDWARE / SOLO LECTURA`; la versión visible todavía no es HW02.
- La pantalla física indica `20.1 kg` y tiene visible la palabra `Gross`.
- En la parte inferior izquierda se ve un símbolo geométrico que podría ser el testigo de estabilidad; a la derecha aparece un pictograma que parece ser batería.
- La cifra `20.1` coincide con BAL-03 en la captura, **pero la fotografía no prueba la identidad de la balanza ni simultaneidad temporal exacta**.

**Comparación documental:** el manual de referencia LP7510 describe testigos distintos para `stable`, `gross`, unidad y batería, y el estado `ST/US/OL` en ciertos modos seriales. Fuente HTML: https://manualzilla.com/doc/5863366/lp7510-user-manual_%E8%8B%B1%E6%96%87_. La similitud visual es indicio, **no prueba de identidad de modelo/firmware**.

**Incógnitas:** no se puede diferenciar con una imagen estática si el testigo inferior izquierdo está encendido o solo visible de fondo; falta imagen/video con peso oscilante y luego detenido, a la misma iluminación/ángulo. No se ha capturado la trama RS232 original.

**Prueba siguiente con operador, no intrusiva:** solicitar grabación breve de la pantalla física mientras se coloca una carga de ensayo, oscila y se inmoviliza, sin pulsar botones, desconectar cables ni intervenir el software Java. Observar si aparece/desaparece el símbolo inferior izquierdo. Confirmar expresamente a qué BAL-0x corresponde el video. Contrastar en paralelo solo valores TCP; NO promover la lectura a `stable=true`.

## 10. Video de oscilación de carga — 19 de noviembre de 2026

Archivo aportado por el cliente: `WhatsApp Video 2026-11-19 at 2.25.50 PM.mp4` (duración 19.61 s, 848x478, 30 fps). Inspección visual con fotogramas distribuidos a lo largo del video.

**Evidencia observada:**
- El indicador muestra cambios considerables de carga en la misma grabación, con lecturas como 3.1, 30.2, 60.0, 47.0, 40.2, 19.4, 0.0 y 49.9 kg.
- Se ve la leyenda `Gross` durante el video.
- No se reconoce ningún testigo o etiqueta `ST`, `US` o cambio luminoso inequívoco que acompañe la variación y posterior detención. La zona izquierda del LCD tiene baja legibilidad, reflejos o marcas; por ello la **ausencia visible no es evidencia de inexistencia del testigo**.
- Hacia los segundos 13–14 el display muestra valores cercanos a `0.0` durante un intervalo corto; posteriormente vuelve a variar. No contiene una referencia sostenida y simultánea de un peso fijo y su estado confirmado por el fabricante.

**Conclusión:** video INCONCLUSO para determinar estado metrológico; el usuario también reporta no percibir cambio de indicador. No habilitar capturas basadas en estabilidad. La siguiente acción de mayor valor es solicitar ficha/manual exacto del fabricante y contrato de salida serial configurada. No repetir videos sin una hipótesis nueva ni acceso a documentación. El parser Java instalado fue comprobado por hash y elimina cualquier estado no numérico antes de TCP; no se puede resolver vía frontend.

**Recomendación HW04:** definir un gate de decisión: (a) fabricante confirma ST/US y trama serial; evaluar revisión de arquitectura con técnico, ventana autorizada, compatibilidad Avicola5 y rollback; (b) no existe estado digital serial: diseñar procedimiento operacional alternativo sujeto a validación del cliente y responsable metrológico, sin elevar consistencia temporal a `stable=true`.

**No se instalaron programas, no se abrieron puertos COM y no se alteró Avicola5.**

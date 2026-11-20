# DB-02-E — Confirmación adicional P01: cantidad = aves por producto

**Fecha:** 2026-11-20. **Fuente:** respuesta textual del interlocutor del proyecto: «Correcto, cantidad de avez por producto. Continuemos y autorizo.»  
**Estado:** **DECISIÓN FUNCIONAL CONFIRMADA + AUTORIZACIÓN DE CONTINUIDAD TÉCNICA EN ENTORNO AISLADO**, no autorización de despliegue en la base operativa ni de creación de recursos con costo.

## 1. Regla confirmada y reconciliación con respuestas previas

- Las existencias T2 se controlan **por producto**, mediante **cantidad de jabas** y **cantidad de aves**.
- Para cada producto, las dos magnitudes se registran separadamente. No convertir jabas en aves ni aves en kilogramos mediante factores supuestos. No dar por válida la salida por sumar solamente jabas si aún quedan aves (ni a la inversa).
- Mantener separadas **condición** y **procedencia** cuando impacten disponibilidad comercial, con visualización simplificable de totales compatibles. Sin trazabilidad ave por ave.
- El peso, cuando exista, conserva fuente de medición y su carácter histórico/operativo. **No queda confirmada** la función de kg como saldo transaccional separado o en conciliación/merma.
- C-001→C-002 directo se documenta en cantidades sin pesar nuevamente. Retorno certificado físicamente por el cliente, traslado completo registrado, aprobación de salida por Auxiliar y nueva `id_carga` siguen siendo hechos separados.
- Auxiliar o chofer habilitado registra transferencias; el Administrador actual asigna permisos a usuarios, sin modificar `public.app_role`.

## 2. Modelo de línea propuesto, pendiente de DDL real

```text
ubicacion / id_carga | producto | condicion_comercial | procedencia_origen
                    | cantidad_jabas: entero no negativo
                    | cantidad_aves: entero no negativo
                    | id_movimiento_confirmado / actor / tiempo
                    | peso_medicion_kg: opcional, SOLO con evidencia de pesada real
```

La elección de enteros no negativos y la regla `jabas > 0 OR aves > 0` para un movimiento son **validaciones técnicas exploratorias QA**: el contrato todavía no resuelve casos de jabas vacías, aves sueltas, aves muertas, conversiones de envase, clasificación o mercadería mixta. No declarar un CHECK definitivo de producción por esta propuesta.

## 3. Ejemplo de saldo ilustrativo, no dato real del cliente

| Producto | Condición | Procedencia | Jabas | Aves |
|---|---|---|---:|---:|
| P | CONDICION_A (placeholder QA) | ORIGEN_A | 10 | 180 |
| P | CONDICION_B (placeholder QA) | DEVOLUCION_B | 5 | 80 |
| Q | CONDICION_A (placeholder QA) | ORIGEN_A | 2 | 40 |

Si se transfieren **10 jabas y 180 aves** de P/CONDICION_A, todavía quedan P/CONDICION_B y Q; el saldo **NO está completo**. Un error de aves (ej. pedir 181 cuando hay 180) deberá abortar tanto el débito de aves como el de jabas. El mismo producto en condiciones distintas no debe compensarse.

## 4. Lo que sigue abierto

1. **P01 — catálogo de condición y disponibilidad:** ¿qué estados concretos usa negocio y quién habilita una devolución para venta? Por ahora `CONDICION_A/B` son placeholders de QA, no un catálogo autorizado.
2. **P01 — kg/merma:** papel de kilogramos en saldos y conciliación, escenarios de mortandad y desviación por báscula. La última respuesta no respondió esa pregunta.
3. **P02 — constancia digital de vacío:** quién captura en Aveliza la certificación física realizada por el cliente, distinta de aprobación del Auxiliar.
4. **P06 — autorización real:** cuentas existentes, alcance por carga, revocación, políticas RLS y prueba con JWT auténtico en staging aprobado.
5. **P03/P04/P05:** correcciones posteriores, históricos, ventas provinciales y SharePoint sin cambios.

**Estado de gates:** P01 mantiene **OPEN con subdecisión de doble cantidad confirmada**; P02/P06 siguen parcialmente definidos y sin sistema productivo de permisos. Staging independiente continúa sin aprobación de costo/owner ni creación. `NO-GO` para ejecutar migraciones sobre Supabase del cliente.

## 5. Próximo experimento técnico autorizado

En GitHub se incorpora un **spike de doble saldo en PostgreSQL 17 desechable**, separado de las tablas DB-02-A/B/C. Ensaya:
- Débito/crédito atómico de `jabas` y `aves` por producto + condición + procedencia;
- Insuficiencia en cualquiera de las magnitudes bloquea todo;
- Condición A no consume la B, ni P consume Q;
- Reintentos misma clave sin doble efecto, conflictos concurrentes;
- Reconciliación independiente de jabas/aves en cada dimensión;
- Evidencia de pesada ausente para traslado directo, sin alterar CONTROL;
- Origen retornado, siguiente carga nueva y único destino de remanente.

**No sustituye las transacciones QA anteriores ni constituye migración productiva.**

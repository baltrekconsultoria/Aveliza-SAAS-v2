# AVZ-INT-03 · paquete para QA conectado (preparado, no ejecutado)

> AVZ-INT-04 sustituye la recuperación por revinculación descrita aquí y responde las solicitudes a Codex. Vigente: sección AVZ-INT-04 del contrato y el manifiesto SQL.

Complementa `docs/AVZ-DES-02A-contrato.md`, sección DES-02A.5, que sigue siendo la referencia de firmas, errores, orden SQL, habilitación sintética, huellas y reversión. Aquí solo figura lo que añade la integración. Nada está instalado, concedido ni publicado.

## SQL del conjunto integrado

La secuencia base del contrato (`20261219100000` … `20261222190000`) **más `20261222200000_f2_des_ticket_coverage_proposal.sql`**: Roberto confirmó que todo producto cargado debe estar en un ticket emitido antes de autorizar la salida. El contrato todavía lo llama «propuesta opcional». Reversión en orden inverso, empezando por `200000`.

**Verificar los bytes antes de instalar.** Las huellas del contrato no salen todas de una misma fuente: 23 de 24 archivos coinciden con la copia del worktree de Codex y `20261222190000…rollback.sql` coincide solo con el blob de Git. Un checkout de Windows convierte a CRLF y no coincide ninguno de los candidatos DES. Codex debe fijar una fuente única (se sugiere el blob de Git) y regenerar las huellas.

## Frontend de QA

Apagado por defecto. Solo para el destino de evaluación autorizado, compilar con `VITE_ENABLE_F2_EVAL_PERSISTENCE=true`, `VITE_F2_T2_MASTERS=true`, `VITE_F2_TRUCK_CONFIRM=true` y, al final, `VITE_F2_DES_ACTIONS=true`. Balanzas físicas e inventario productivo, apagados.

## Recorrido y resultado esperado

| # | Caso | Esperado |
|---|---|---|
| 1 | Sede con módulo `M1`; luego sin módulos | Selector con `M1`; sin módulos, aviso y emisión deshabilitada |
| 2 | Guardar pesada y vincular fuente | «Pendiente de cobertura» → «Cobertura acreditada» |
| 3 | Fuente sin saldo; recargar | La pesada se conserva; sigue pendiente; se puede reintentar |
| 4 | Cortar la red al vincular; recargar | Acreditada desde servidor (`replayed`), una sola reserva |
| 5 | Dos pesadores sobre el mismo saldo, a la vez | Uno reserva y el otro recibe `DES_ORDINARY_UNAVAILABLE` |
| 6 | Sin ticket y con ticket parcial | No se autoriza (pantalla y `DES_EXIT_TICKET_REQUIRED`) |
| 7 | Todo documentado, con pendientes justificados | Se autoriza |
| 8 | Reintentar guardar, vincular, emitir y autorizar | Sin duplicar pesada, reserva, ticket ni consumo |

El caso 5 solo se puede certificar contra SQL: el adaptador local cambia el saldo entre pasos y no prueba concurrencia ni bloqueos.

## Límites y solicitudes a Codex

1. **No hay lectura del estado de cobertura.** La pantalla recuerda en el navegador qué fuente pidió y, tras recargar, repite la vinculación (idempotente; si antes falló y ahora hay saldo, queda reservada). En otro equipo o usuario las pesadas figuran pendientes; si la fuente quedó sin saldo, `f2_eval_excess_sources` ya no la lista y no se puede recuperar desde pantalla. Se pide una lectura por jornada: pesada, fuente, cantidad y estado.
2. **Fuentes elegibles ordinarias:** se usa `f2_eval_excess_sources`, que lee la misma tabla de fuentes que la vinculación, filtrando en pantalla por `originId`. El contrato no la declara para este uso: confirmarlo o publicar una lectura propia.
3. **Emisión sin cobertura:** la pantalla no emite el ticket hasta acreditar todas sus pesadas; el servidor sí lo permitiría. Si la regla se aprueba, pedir la guarda en `f2_eval_emit_ticket`.
4. Huellas (arriba) y retirar «opcional» de `200000`.

## Pendiente de confirmación funcional

Longitud y política de numeración (seis dígitos es solo presentación propuesta) y bloqueo de emisión sin cobertura.

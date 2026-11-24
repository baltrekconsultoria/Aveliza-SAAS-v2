# DB-02-N G2 — evidencia de carrera HTTP/JWT y reconciliación (24-11-2026)

**Resultado: G2 PASS / G3 NO EJECUTADO / G4 NO EJECUTADO.**

## Ejecución autenticada de TI

TI ejecutó `scripts/qa/t2CreateNextConcurrency.qa.ps1 -Execute` en copia local `Aveliza-DB02N-CIERRE`, bajo riesgo sin backup expresamente aceptado (entorno compartido T1/T2). Las dos identidades Admin QA y Chofer QA autenticaron correctamente (HTTP 200); no guardar contraseñas ni JWT.

- Raíz: C-001 de pruebas previamente autorizada.
- Solicitud A: HTTP **200**, un nuevo sucesor **C-002**, `inherited_grants=2`, `replayed=false`.
- Solicitud B: HTTP **409**, `T2_SUCCESSOR_ALREADY_EXISTS`, sin crear segunda carga.
- Ventana de solapamiento HTTP en cliente: **1,188 ms**. Esto no mide la espera del lock PostgreSQL.
- Reintento con la `request_key` ganadora: HTTP **200**, mismo C-002 y `replayed=true`.
- Verificaciones del runner: las 5 aserciones PASS, incluida consulta HTTP con el mismo JWT del Chofer para `transfer.record` y `empty.record` en C-002.

## Reconciliación independiente de Supabase (solo SELECT)

| Medición | Valor |
| --- | ---: |
| Raíces C-001 | 1 |
| Sucesores de C-001 | 1 |
| Total de cargas T2 | 2 |
| Grants heredados en C-002 | 2 |
| Grants heredados activos en C-002 | 2 |
| Vínculos válidos a grants de C-001 | 2 |
| Misma unidad y mismo Chofer | 1 |
| Recibos de `load.create_next` persistidos | 1 |
| Auditorías `AUTO_INHERITED` | 2 |
| Recibos de `revoke` | 0 |
| `private_permission_allowed` sobre ambos grants de C-002 | TRUE / TRUE |

La carga sucesora validada es `5d41f2ff-400b-4cc1-aba7-cb8185f6af4e`. Las dos IDs de grant deben obtenerse de `scripts/qa/t2Db02NGetC002Grants.readonly.sql` al comenzar G3, no publicarse junto a credenciales.

### Interpretación

Se confirma el comportamiento observable de concurrencia y unicidad, idempotencia y herencia efectiva, incluyendo registro auditado. Un conflicto HTTP 409 no es una prueba instrumentada del bloqueo interno; la unicidad del sucesor y el estado final sí se reconciliaron contra Postgres.

**No reejecutar la carrera C-001→C-002.** Existe una C-002 persistente que debe conservarse como fixture de G3.

## Gate G3

Requiere `-PreflightOnly` de `t2RevokeEffective.qa.ps1` usando los dos IDs heredados de C-002, mismo Admin QA y Chofer QA. Revisa previews: uno `LOAD_ONLY` y uno `SUBTREE`, ambos con `affected_count=1`. `SUBTREE` en el grant hoja no demuestra la cascada a C-003 (G4 separado).

**Importante:** cualquier ejecución con `-Execute` cambia dos grants reales del esquema privado `t2`; no reintentar tras fallo parcial sin reconciliar. El sistema Netlify público sigue sintético y sin Supabase.

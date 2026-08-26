# 0003 — Catálogos con desactivación suave, sin borrado físico

**Estado:** Aceptada e implementada (patrón consistente en todos los catálogos).

## Contexto

Un catálogo (proveedor, granja, transportista, destino, origen, producto) puede quedar referenciado por filas históricas (Pedidos, Rutas). Borrarlo físicamente rompería esas referencias o forzaría un `ON DELETE CASCADE`/`SET NULL` que perdería información.

## Decisión

Todo catálogo usa `is_active boolean` (o `status` en el caso de Flota) para desactivación. Ninguna tabla de catálogo tiene política RLS de `DELETE` — el borrado físico está bloqueado a nivel de base de datos, no solo por convención de UI. "Quitar" un catálogo siempre es `is_active = false`.

## Consecuencias

- Un catálogo desactivado sigue siendo consultable por quien tenga SELECT, y su historial de uso permanece íntegro.
- La UI debe filtrar explícitamente por `is_active` al ofrecer opciones para uso nuevo, mostrando igualmente los inactivos en modo lectura/gestión.
- No existe una vía de "limpieza" de catálogos no usados — es una decisión consciente, no un olvido.

Ver [docs/CATALOGS.md](../CATALOGS.md).

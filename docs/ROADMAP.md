# Roadmap de Aveliza

**Gobernanza vigente desde el 07/12/2026:** [adopción GOV-SIMPLIFY-05](GOV_ADOPTION_20261207.md).

**Corte: 07/12/2026 — GOV-SIMPLIFY-04.** Priorizar integración funcional y persistencia. [Estado actual](PROJECT_STATUS.md) contiene evidencia; [handoff](HANDOFF.md) continuidad; [matriz](GOV_RESTRICTIONS_REVIEW_20261207.md) vigencia de bloqueos. [Roadmap anterior](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/19b3022835cf119e4a0ac691c496f11d37e20461/docs/ROADMAP.md).

## Fase 1 — Compras y T1

Preservar operación y compatibilidad T1. Conciliar kilometraje/PostHog/release en el corte correspondiente; no mezclar compras T1 con ventas o reparto T2. Renovación selectiva de las siete concesiones de evaluación, no reactivar permisos masivamente.

## Fase 2 — Integración y salida operativa T2

Vercel es destino F2 por decisión Data 07/12; Netlify en pausa. Mantener comprobaciones equivalentes de Vercel; no alterar otros alojamientos por inferencia.

| Prioridad | Actividad | Criterio de avance |
| --- | --- | --- |
| 1 | Conciliar código/backend | Recuperar siete migraciones instaladas ausentes de candidata, comparar originales y cadena reproducible; no reinstalar. |
| 2 | Acceso a compras, ventas, stock | Permisos T1 acotados, alcance de ventas y selectividad, stock global/frescura y físico diferenciados. |
| 3 | Integración persistente | Inventario de contratos P06/P07, matriz UI-RPC-tablas y pruebas aisladas de asignación, recepción, pesadas, despacho, reparto y correcciones. Avanzar en paralelo donde no dependa de 1/2. |
| 4 | Réplica de ventas | SharePoint fuente oficial; réplica instalada, worker OFF. Acreditar identidad, grant, semántica, cobertura, retención, frescura y recuperación antes de activación. SP-12 específico de su piloto. |
| 5 | Evaluación Vercel | Artefacto exacto, CI, destino y alcance, Auth/privacidad y smoke autorizado. Diferenciar evaluación de escritura real. |
| 6 | Aceptación y salida | Fuentes reales, stock, identidad, permisos, transacciones, idempotencia, recarga, concurrencia, revocación, regresión T1, recuperación y decisión funcional. Aceptación integral y salida general para usuarios autorizados, no pilotos productivos repetitivos. |

R2, hardware y otras integraciones solo bloquean operaciones que los requieren; no simular evidencia real. Reutilizar backend existente; no modificar controles, permisos, datos o migraciones productivos fuera de autorización aplicable. Conservar Supabase compartido y separación de entornos; no crear staging cloud adicional por inferencia.

## Gobernanza

GOV-SIMPLIFY-01/02/03: autonomía, reglas proporcionales, vigencia; GOV-SIMPLIFY-04: estado consolidado. GOV-SIMPLIFY-05: comunicación y propagación restante a ramas activas. Aplicar [AGENTS.md](../AGENTS.md).

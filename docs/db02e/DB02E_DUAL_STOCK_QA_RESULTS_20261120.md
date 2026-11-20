# DB-02-E | Ejecución QA de doble saldo T2 (jabas + aves)

**Fecha:** 2026-11-20.  
**Resultado CI:** **PASS AISLADO** — [GitHub Actions run #44817573678](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44817573678), PostgreSQL 17 descartable.  
**NO** se conectó ni escribió al Supabase del cliente. **NO** se aprobó un proyecto staging real, migraciones, RLS JWT, UI, liquidador ni hardware.

## Fuente funcional

[DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md](DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md): la «cantidad» es la **cantidad de aves por producto**, adicional a la cantidad de **jabas**, ambas independiente del peso. Se separa el stock por condición y procedencia relevante a disponibilidad comercial. Se prioriza interfaz simple sin perder origen.

## Artefactos protegidos y pruebas

- [DB02E_DUAL_STOCK_QA_DO_NOT_APPLY.sql](DB02E_DUAL_STOCK_QA_DO_NOT_APPLY.sql): **NO migración**; contiene un fusible `DO RAISE EXCEPTION` y `ROLLBACK` para evitar ejecución accidental. Define 3 tablas QA + 3 funciones `SECURITY INVOKER` en `t2_qa`: saldo de apertura ficticia, saldo actual ficticio, transferencias y conciliación de doble magnitud. `RLS ENABLE + FORCE`, ningún GRANT ni POLICY a usuarios ordinarios.
- [Fixture](../../tools/db02e/dual-stock-fixture.sql): siete cargas ficticias C601–C607, productos P/Q, condición A/B y dos procedencias ficticias, con retornos simulados.
- [Casos seriales](../../tools/db02e/dual-stock-serial.sql): bloqueos por insuficiencia de aves o jabas, rollback conjunto, condiciones/procedencias preservadas, destinos exclusivos, reenvío idéntico, reconciliación de aves, certificado humano y **sin nueva pesada**.
- [Concurrencia de dos sesiones](../../tools/db02e/dual-stock-concurrent.sh): solicitudes de 8 jabas/80 aves compiten por un origen de 10/100, solo una confirma; dos reintentos simultáneos de 5/50 comparten un efecto.
- [Lint estático](../../tools/db02e/verify-dual-qa.cjs): comprueba bloqueo de ejecución y protección de permisos, preserva `P01 = open` y **NO-GO**.
- [CI aislada](../../.github/workflows/t2-db02e-dual-stock-isolated.yml): primero repite validaciones DB02-A/B/C, luego compila las nuevas tablas y ejecuta pruebas DB02E en PostgreSQL descartable.

## Límites — no confundir PASS con migración

1. `t2_qa.dual_*` es una **proyección aislada de QA**, independiente del ledger QA anterior. Antes de producción habrá que unificar modelos, reconciliación y correcciones; no desplegar ambos como fuentes dobles de stock.
2. Se probaron jabas/aves como enteros no negativos, pero falta política de negocio para jabas vacías, aves sin java, mortandad, conversiones y condición comercial.
3. Los códigos `QA_COND_A/B` y `QA_ORIGIN_A/QA_RETURN_B` son **placeholders**; no equivalen a catálogos aprobados ni declaran disponibilidad automática.
4. Los kilogramos **no** participan en esta transferencia directa sin pesada. Su rol en saldos, merma y liquidación sigue pendiente.
5. El `actor_id` en pruebas es un UUID ficticio sin verificación JWT. No hay permisos reales del Auxiliar/Chofer ni decisión sobre registrador digital del vacío.
6. El chequeo de origen vacío sirve solo como **diagnóstico QA**, no concede aprobación de salida. Autorización continúa siendo del Auxiliar.
7. No existe staging Supabase aprobado ni se ha autorizado modificar la base operativa; el «continuemos y autorizo» se aplicó al trabajo de diseño y QA aislada sin costo.

## Estado de gates

- **P01**: unidad de cantidad **CERRADA** = aves por producto; modelo por jabas y aves confirmado. Gate global **ABIERTO** por condiciones comerciales, tratamiento de kg/merma y situaciones físicas especiales.
- **P02**: Auxiliar/Chofer registran movimientos si se habilitan; pendiente responsable que registra certificación física del cliente en la app.
- **P06**: Administrador asigna permisos dentro de los cinco roles actuales; pendiente implementación segura por acción/cuenta/carga y pruebas con JWT de staging.
- **P07/P08**: staging aislado y costos siguen sin aprobación formal y no se ha creado.
- **P03/P04/P05/P09–P13**: mantienen bloqueantes existentes.

**Próxima validación corta sugerida:** cerrar catálogo mínimo de condición/disponibilidad de devoluciones, manteniendo simple la interfaz. Después, roles con cuentas reales en entorno autorizado y RLS de staging.

# DEVELOPMENT_RULES.md

## 1. Propósito

Este documento define las reglas obligatorias de desarrollo, colaboración, versionado y seguridad del proyecto **Aveliza SaaS**.

Aplica a todas las personas y asistentes de inteligencia artificial que trabajen sobre el repositorio.

Para el estado real del sistema (schema, RPCs, módulos, reglas de negocio, deployment), ver [README.md](README.md), que enlaza a la documentación canónica en `docs/`. Este documento cubre flujo de trabajo, convenciones y estándares técnicos. El modelo de autonomía, autorizaciones y gestión de bloqueos se define en [AGENTS.md](AGENTS.md); no se establecen aquí aprobaciones adicionales.

---

## 2. Stack oficial

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- Componentes reutilizables estilo shadcn/ui
- Lucide React para iconografía

### Backend objetivo
- Supabase
- PostgreSQL
- Supabase Auth
- Row Level Security (RLS)

### Archivos
- Supabase Storage para fotos, evidencias y archivos pesados (`farm_reference_media`, evidencia fotográfica de kilometraje) — implementado vía `supabase.storage`, no Cloudflare R2 (R2 fue la intención original en este documento pero nunca se implementó; ver §13)
- Postgres conserva metadatos, referencias (`storage_bucket`/`storage_path`) y URLs firmadas

### Integraciones
- Power BI público embebido
- GitHub para control de versiones
- Antigravity como entorno de desarrollo asistido

---

## 3. Estrategia de ramas

### Ramas principales
- `main`: versión estable y validada.
- `development`: integración funcional y lógica de negocio.
- `design`: cambios visuales, maquetación y refinamiento de interfaz.

### Ramas de trabajo recomendadas
- `feature/<nombre>`: nuevas funcionalidades.
- `fix/<nombre>`: correcciones puntuales.
- `design/<nombre>`: cambios visuales específicos.
- `docs/<nombre>`: documentación.

### Reglas
1. No desarrollar directamente sobre `main`.
2. Los cambios funcionales parten de `development`.
3. Los cambios exclusivamente visuales parten de `design`.
4. Una funcionalidad con cambios visuales y lógicos debe desarrollarse en una rama `feature/*` creada desde `development`.
5. `design` no debe convertirse en una segunda rama productiva independiente.
6. Antes de integrar cambios visuales a `development`, revisar conflictos y validar que la lógica no se haya perdido.
7. `main` solo recibe cambios validados desde `development`.

---

## 4. Inicio de trabajo

Usar la rama de trabajo existente o crear una rama desde la base correspondiente (ver §3). Verificar rama, SHA y estado local; conservar modificaciones de otros colaboradores. Los candidatos de integración pueden continuar desde una base acordada, sin reiniciar ni mezclar frentes.

---

## 5. Flujo diario de trabajo

1. Identificar el objetivo y el alcance autorizado según AGENTS.md.
2. Implementar y probar los cambios pertinentes, reutilizando contratos existentes.
3. Revisar el diff y versionar únicamente los archivos intencionales con un commit claro.
4. Publicar en la rama de trabajo y abrir PR cuando corresponda, tras verificar sus efectos y las reglas de integración.

La integración a development debe respetar la revisión del equipo, las protecciones y la CI aplicables. No realizar merges automáticos ni desplegar por el mero hecho de terminar una tarea. Para diseño, conservar la estrategia de ramas de §3.

---

## 6. Verificación antes de publicar cambios

- Confirmar rama, remoto, diff y cambios concurrentes; actualizar referencias y resolver divergencias sin sobrescribir trabajo ajeno.
- Revisar secretos y efectos de CI, hooks o despliegues asociados al destino.
- Ejecutar pruebas proporcionales al cambio (ver §15). Un cambio exclusivamente documental requiere revisión de contenido, enlaces afectados y diff, no una compilación funcional por defecto.
- Publicar si las comprobaciones pertinentes pasan y la operación está comprendida en el alcance autorizado. Si el destino activa producción, aplicar Nivel 3 de AGENTS.md.

No repetir verificaciones sin cambios relevantes; registrar las limitaciones reales y respetar los checks obligatorios de la plataforma.

---

## 7. Límites de seguridad y operaciones de impacto

Requieren autorización expresa, análisis de impacto y recuperación: operaciones destructivas de Git (reset --hard, clean -fd, push --force, eliminación de ramas), eliminación de datos o migraciones, cambios directos en main, migraciones y publicaciones productivas. Main solo recibe cambios validados conforme a §3.

No versionar archivos con secretos, exponer claves privadas, usar service role en frontend, abrir RLS indiscriminadamente ni sustituir controles efectivos por validaciones visuales. No eliminar datos o migraciones sin respaldo adecuado; no reemplazar módulos completos sin revisar impacto y compatibilidad.

Las renovaciones específicas y pruebas conectadas se rigen por los niveles de AGENTS.md. Una autorización de desarrollo no concede por sí sola acceso a datos reales ni autorización productiva.

---

## 8. Convención de commits

Formato recomendado:

```text
tipo: descripción breve
```

Tipos:
- `feat`: funcionalidad
- `fix`: corrección
- `refactor`: reorganización sin cambio funcional
- `design`: cambio visual
- `docs`: documentación
- `test`: pruebas
- `chore`: mantenimiento
- `db`: migraciones o cambios de base de datos

Ejemplos:

```text
feat: agregar CRUD de proveedores
fix: corregir autocompletado de unidad por chofer
design: mejorar modal de nuevo pedido
docs: agregar contexto de arquitectura
db: crear tablas de rutas y cargas
```

---

## 9. Reglas de React y TypeScript

1. TypeScript strict debe mantenerse activo.
2. No usar `any` salvo justificación documentada.
3. Las interfaces de dominio deben estar centralizadas.
4. Evitar componentes monolíticos.
5. Separar:
   - vistas
   - componentes
   - hooks
   - servicios
   - tipos
   - utilidades
6. No duplicar lógica de negocio en componentes distintos.
7. Los cálculos deben implementarse en funciones puras reutilizables.
8. Los formularios deben tener validación explícita.
9. Los estados completados o bloqueados no deben poder editarse desde UI ni desde servicios.
10. Toda acción asíncrona debe manejar carga, error y éxito.

---

## 10. Reglas de componentes y estilos

- Mantener la identidad visual Aveliza.
- Primario: `#971D75`
- Navegación: `#76005A`
- Acento: `#B60056` o `#E3086D`
- Fondo: `#F9F9FC`
- Verde: estados correctos o activos
- Rojo: errores o inactivos
- Naranja: advertencias o diferencias
- Tipografía: Inter
- Radio estándar: 8 px
- No introducir azul como color principal.
- Los componentes deben ser responsive.
- Evitar duplicar iconos y símbolos en botones.
- Las tablas complejas deben convertirse en cards en mobile.

---

## 11. Reglas de datos

1. `localStorage` es temporal y no será fuente productiva de verdad.
2. Los catálogos maestros deben migrarse a PostgreSQL.
3. Los nombres visibles pueden conservarse como snapshots históricos, pero las relaciones deben usar IDs.
4. No hardcodear IDs productivos.
5. No borrar físicamente registros históricos utilizados; usar estados activos/inactivos.
6. Las rutas completadas quedan bloqueadas.
7. Los saldos pendientes deben recalcularse desde datos reales, no desde estados visuales.

---

## 12. Reglas de Supabase

- Toda tabla debe crearse mediante migración.
- RLS debe estar habilitado por defecto.
- Las políticas deben basarse en usuario, rol y organización cuando corresponda.
- No usar service role en frontend.
- No confiar en validaciones exclusivamente visuales.
- Las operaciones críticas deben validarse en base de datos o backend.
- Los enums y restricciones deben reflejar reglas de negocio.
- Las migraciones deben ser pequeñas, revisables y reversibles cuando sea posible.
- No editar una migración ya aplicada en producción; crear una nueva.

---

## 13. Reglas de almacenamiento de archivos (Supabase Storage)

> **Corrección (2026-08-28):** este documento originalmente especificaba Cloudflare R2 como backend de archivos. Eso nunca se implementó — el código real (`farmMediaRepository.ts`, evidencia de kilometraje) usa `supabase.storage`. Las reglas siguientes son las mismas intenciones de seguridad, aplicadas al backend real.

- Supabase Storage guarda fotos, comprobantes y evidencias (referencia de granja, odómetro de kilometraje/combustible).
- La base de datos guarda metadatos y la ruta del objeto (`storage_bucket`/`storage_path`), nunca el archivo en sí.
- Los buckets no deben quedar públicos por defecto.
- El acceso debe realizarse mediante URLs firmadas o RPCs que validen autorización (ver `mileage_log_photo_path_authorized`, `farm_driver_can_upload_media`).
- Los nombres de archivos deben ser seguros y únicos.
- Validar tamaño, extensión y MIME type antes de subir.
- No guardar credenciales de Storage en el repositorio.

---

## 14. Variables de entorno

Debe existir `.env.example` sin valores reales.

Variables previstas:

Variables reales (ver `.env.example` en la raíz del repo):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_AUTH_MODE=mock
```

> **Corrección (2026-08-28):** el nombre real leído por `src/lib/supabase.ts` es `VITE_SUPABASE_PUBLISHABLE_KEY` (terminología actual de Supabase para la clave pública), no `VITE_SUPABASE_ANON_KEY`. `VITE_AUTH_MODE` alterna entre `mock` (datos locales, sin Supabase) y `supabase` (Cloud real) — ver `docs/AUTH_BOOTSTRAP.md`. `VITE_POWER_BI_PUBLIC_URL` no se pudo confirmar en el código auditado; si el módulo Power BI lo usa, documentarlo aquí cuando se verifique.

Los secretos de servidor (service role key, etc.) deben vivir únicamente en el entorno seguro correspondiente (Supabase Dashboard / Edge Function secrets) y nunca en el repositorio ni en `.env` versionado.

---

## 15. Pruebas proporcionales al cambio

| Tipo de cambio | Verificación pertinente |
| --- | --- |
| Documentación | Contenido, coherencia, enlaces afectados y diff sin cambios funcionales. |
| UI y comportamiento | Build/typecheck cuando aplique, flujo afectado, estados carga/error/vacío, responsive y regresión relacionada. |
| Lógica de negocio | Pruebas unitarias, invariantes, compatibilidad y regresión del flujo afectado. |
| Backend, permisos o persistencia | Contratos, RLS y roles afectados, pruebas positivas y negativas, integridad, idempotencia, concurrencia y recuperación según impacto. |
| Release | Checks obligatorios, build, regresiones y validación del entorno y versión autorizados. |

Para cambios funcionales que afecten la aplicación, verificar que compila y que el flujo modificado funciona sin errores críticos; comprobar edición/bloqueo, datos existentes e identidad visual cuando corresponda. Reutilizar evidencia solo si la versión, componente y dependencias relevantes no han cambiado. Si una prueba imprescindible no puede ejecutarse, reportarla como pendiente y no declarar validado ese alcance.

---

## 16. Definition of Done

Una tarea queda lista para revisión cuando cumple el requerimiento, conserva compatibilidad y supera las pruebas pertinentes, no introduce secretos, tiene un diff/commit revisable y actualiza la documentación afectada.

Distinguir implementación, validación, integración, despliegue y aprobación funcional. No exigir publicación o integración para cerrar una tarea cuyo alcance sea preparar un candidato; no confundir una entrega parcial con una funcionalidad productiva certificada.

---

## 17. Uso de asistentes de IA

Aplicar [AGENTS.md](AGENTS.md) como referencia de autonomía, autorizaciones, continuidad y gestión de bloqueos. Analizar el repositorio real, consultar referencias pertinentes, mantener compatibilidad y no inventar rutas o evidencias. No repetir aprobaciones ni documentación ya cubiertas; continuar con tareas independientes cuando una operación esté bloqueada.

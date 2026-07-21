# DEVELOPMENT_RULES.md

## 1. Propósito

Este documento define las reglas obligatorias de desarrollo, colaboración, versionado y seguridad del proyecto **Aveliza SaaS**.

Aplica a todas las personas y asistentes de inteligencia artificial que trabajen sobre el repositorio.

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
- Cloudflare R2 para fotos, PDF, evidencias y archivos pesados
- Supabase conservará metadatos, referencias y URLs firmadas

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

## 4. Creación inicial de ramas

Desde una copia limpia y actualizada de `main`:

```bash
git checkout main
git pull origin main
git checkout -b development
git push -u origin development

git checkout main
git checkout -b design
git push -u origin design
```

Después:

```bash
git checkout development
```

La rama de trabajo funcional por defecto será `development`.

---

## 5. Flujo diario de trabajo

### Para una funcionalidad

```bash
git checkout development
git fetch origin
git pull origin development
git checkout -b feature/nombre-de-la-funcionalidad
```

Al terminar:

```bash
git status
npm run build
git add .
git commit -m "feat: descripcion breve"
git checkout development
git pull origin development
git merge feature/nombre-de-la-funcionalidad
npm run build
git push origin development
```

### Para diseño

```bash
git checkout design
git fetch origin
git pull origin design
git checkout -b design/nombre-del-cambio
```

Al terminar, integrar primero a `design` y luego revisar manualmente su incorporación a `development`.

---

## 6. Regla obligatoria antes de push

Antes de cualquier `git push`:

1. Confirmar la rama actual.
2. Confirmar que no existan cambios no deseados.
3. Ejecutar `git fetch origin`.
4. Actualizar la rama local con su rama remota.
5. Resolver conflictos localmente.
6. Ejecutar `npm run build`.
7. Probar la funcionalidad modificada.
8. Revisar que no se hayan incluido secretos.
9. Hacer push solamente si todo es correcto.

Comandos mínimos:

```bash
git status
git branch --show-current
git fetch origin
git pull origin <rama-actual>
npm run build
git push origin <rama-actual>
```

---

## 7. Acciones prohibidas sin autorización explícita

- `git reset --hard`
- `git clean -fd`
- `git push --force`
- Eliminar ramas remotas
- Modificar directamente `main`
- Subir archivos `.env`
- Exponer claves de Supabase, R2 o cualquier secreto
- Usar `SUPABASE_SERVICE_ROLE_KEY` en frontend
- Abrir políticas RLS tipo “cualquiera puede acceder”
- Eliminar datos o migraciones sin respaldo
- Reemplazar módulos completos sin revisar su impacto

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

## 13. Reglas de Cloudflare R2

- R2 guardará fotos, PDF, comprobantes y evidencias.
- La base de datos guardará metadatos y claves de objeto.
- Los buckets no deben quedar públicos por defecto.
- El acceso debe realizarse mediante URLs firmadas.
- Los nombres de archivos deben ser seguros y únicos.
- Validar tamaño, extensión y MIME type.
- No guardar credenciales R2 en el repositorio.

---

## 14. Variables de entorno

Debe existir `.env.example` sin valores reales.

Variables previstas:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_POWER_BI_PUBLIC_URL=
```

Los secretos de servidor deben vivir únicamente en el entorno seguro correspondiente.

---

## 15. Pruebas mínimas

Antes de completar una tarea:

- La app inicia localmente.
- `npm run build` termina sin errores.
- No hay errores críticos en consola.
- El rol afectado conserva sus permisos.
- Los datos anteriores siguen cargando.
- La pantalla modificada funciona en desktop.
- Se revisa el comportamiento responsive básico.
- Se prueban estados vacío, error y carga.
- Se prueba edición y bloqueo cuando corresponda.

---

## 16. Definition of Done

Una tarea está terminada solo cuando:

1. Cumple el requerimiento.
2. No rompe módulos existentes.
3. Compila.
4. Tiene permisos correctos.
5. Tiene validaciones.
6. Maneja errores.
7. Respeta identidad visual.
8. No introduce secretos.
9. Actualiza documentación si cambia arquitectura o reglas.
10. Tiene un commit claro y revisable.
11. Fue integrada sobre una rama actualizada.
12. Está lista para revisión.

---

## 17. Uso de asistentes de IA

Los asistentes deben:

- Leer `AI_CONTEXT.md`, `PROJECT_SPEC.md` y este archivo antes de modificar código.
- Analizar el repositorio real.
- No inventar rutas ni archivos.
- No eliminar código sin explicar el impacto.
- Proponer cambios por etapas.
- Indicar archivos involucrados.
- Mantener compatibilidad con datos existentes.
- Solicitar confirmación antes de acciones destructivas.
- Actualizar `AI_CONTEXT.md` cuando una decisión funcional o técnica cambie.

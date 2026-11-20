# DB-02-G | P02 — Registrador digital del certificado de camión vacío CONFIRMADO

**Fecha:** 2026-11-20 (Perú).  
**Fuente:** confirmación explícita del interlocutor del proyecto: «Confirmo P02: el Auxiliar o el Chofer puede registrar digitalmente la certificación física de camión vacío realizada por el cliente, siempre con permiso sobre la carga».  
**Estado:** **RESPONSABILIDAD FUNCIONAL CONFIRMADA; P02 ABIERTO SOLO POR IDENTIDADES, PERMISOS REALES Y OTROS DETALLES TÉCNICOS**.  
**Propuesta anterior:** [DB02G_EMPTY_CERTIFICATION_P02_PROPOSAL.md](DB02G_EMPTY_CERTIFICATION_P02_PROPOSAL.md). La alternativa **C** se convierte en regla confirmada; las alternativas A/B pasan a ser opciones históricas no elegidas.

## 1. Regla de negocio confirmada

1. **Cliente:** examina y **certifica físicamente** que el camión está vacío. No se exige crearle una cuenta Aveliza ni un nuevo rol.
2. **Auxiliar O Chofer:** cualquiera de los dos puede **registrar digitalmente** en Aveliza la declaración física del cliente **si posee permiso vigente sobre esa carga**. No es requisito que ambos registren ni aprueben la misma declaración.
3. **Auxiliar:** autoriza **separadamente** la siguiente salida C-002. Un Chofer que registra la constancia **no adquiere** ese permiso. El rol funcional Auxiliar seguirá asociado a una cuenta existente: **no añadir** `auxiliar` al enum de roles.
4. La constancia digital del cliente **no sustituye** la verificación de retorno, el traslado completo del remanente a **un único destino**, la conciliación de **jabas y aves por producto/condición/procedencia** ni la aprobación de salida.
5. La constancia se asocia a la **carga retornada C-001**; la aprobación posterior identifica **C-002**, con ID de carga distinto aunque se trate del mismo vehículo.
6. La cuenta del registrador, la referencia al cliente certificador y los momentos de certificación/registro deben distinguirse en el diseño auditado. Firma, fotografía, documento adjunto y otros respaldos **no** se declaran obligatorios sin nueva decisión.
7. El Administrador actual administra asignaciones de permisos sin crear nuevos roles. La regla de negocio **no** implica permiso universal a todos los `driver`, `administrator` o usuarios autenticados.

## 2. Validación de comportamiento esperada

| ID | Escenario | Resultado |
|---|---|---|
| G-11 | Auxiliar con permiso activo para C-001 registra certificado otorgado por cliente | **Permitido** en QA; registrador y certificador quedan distintos |
| G-12 | Chofer con permiso activo para C-001 registra certificado del cliente | **Permitido** en QA; no concede aprobación de segunda salida |
| G-13 | Otro Chofer sin permiso, usuario inactivo o permiso de C-099 intenta registrar C-001 | **Denegado** |
| G-14 | Se reenvía idéntica declaración con la misma clave | **Sin duplicados** |
| G-15 | Certificado humano sin saldo conciliado de 0 jabas y 0 aves | **Bloquea siguiente salida** |
| G-16 | Certificación y saldo cero sin aprobación Auxiliar de C-002 | **Bloquea siguiente salida** |

**QA:** [Simulador aislado](../../tools/db02g/empty-certification-qa.cjs), [pruebas](../../tools/db02g/empty-certification-qa.test.cjs), [GitHub Actions](../../.github/workflows/t2-db02g-empty-certification-qa.yml). Son permisos simulados: **no son JWT/RLS reales** y no escriben tablas operativas.

## 3. Lo pendiente, sin reabrir la decisión C

- **P02 técnico:** asociar identidades concretas del Auxiliar/Chofer, alcance de cargas y trazabilidad; resolver quién registra físicamente la referencia del cliente en la interfaz, tratamiento de corrección de constancias y duplicidad entre personas. La elección del **registrador funcional** está confirmada y **no requiere volver a preguntarse**.
- **P06 seguridad:** permisos `empty.record` asignados por administrador a usuario + acción + carga, identidad real `auth.uid()` en servidor, cuenta activa, revocación y pruebas RLS/JWT en un staging aprobado.
- **P01/P03/P04:** stock real, correcciones/descendientes e historial, con QA previa no productiva.
- **P07/P08:** staging aún no creado/aprobado (costos y responsable).

**NO-GO:** esta decisión **no** aprueba crear recursos Supabase con costo, aplicar migraciones, abrir GRANT/RLS al público, modificar `src`, ni desplegar producción.

# PERSIST-07 — Contrato de apertura productiva (25/11/2026)
Estado: propuesta de integración y prerequisitos, no autorización para sembrar ni liberar T2.
## Auditoría alojada, exclusivamente agregada
- public.profiles: 4 administradores activos, 30 perfiles driver activos. 27 perfiles driver con un registro activo de conductor, 3 sin registro activo, 0 duplicados activos. 4 con registro activo único y exactamente una asignación abierta a unidad activa; 76 unidades activas. La cifra 4 no significa usuarios de piloto ni concesión de permiso.
- t2.loads=2, t2.load_readiness=1; no se acredita naturaleza productiva de esos registros. t2.operational_duties y action_grants vigentes=0. t2.inventory_buckets/demands/reservations=0/0/0. P06 buckets/lots/routes=0/0/0. No stock inicial ni permisos operativos reales.
- public.purchase_orders=347, purchase_order_items=594, routes=514, route_lines=911. Son conteos de tablas T1, no backlog T2 ni confirmación de disponibilidad. No copiar toda la historia, ni interpretar cantidades solicitadas o despachadas como stock físico.
## Matriz de fuentes y reglas
| Entidad | Fuente propuesta | Clave y condición | Responsable / estado |
|---|---|---|---|
| Identidad | public.profiles + Auth sesión viva | UUID exacto, perfil activo y rol; sin usuarios nuevos ni contraseña técnica | TI, patrón acreditado en CI |
| Flota y conductor | public.fleet_units/drivers/driver_fleet_assignments | UUID, estado activo, una asignación abierta válida; capacidad_crates validada por tipo de unidad | TI + logística; 3 vínculos faltantes, 26 perfiles sin coincidencia única completa |
| Función Auxiliar/Chofer | t2.operational_duties | decisión explícita del responsable; vigencia y revocación | funcional/TI; 0 activos |
| Permisos por carga | t2.action_grants | carga UUID, sujeto elegible, acción exacta, auditoría; herencia transfer.record/empty.record al mismo chofer | TI + funcional; 0 vigentes |
| Permisos por dominio | P06 grants/reception_grants/route_grants | actor UUID, carga/lote/ruta y operación exacta; no inferir derechos de t2.action_grants | matriz de responsables pendiente; alta mediante comando auditado |
| Compras/recepción | public.purchase_orders + purchase_order_items o fuente SharePoint oficialmente aprobada | ID pedido + línea, versión fuente vigente, estado comercial elegible, conciliación y unidad | compras/funcional; confirmar fuente primaria y estados de inclusión |
| Demanda de reparto | public.routes + route_lines o fuente SharePoint oficialmente aprobada | ID ruta/línea/pedido cliente, revisión; saldo pendiente conciliado y alcance T2 | logística/funcional; no derivar stock ni crear rutas duplicadas |
| Cargas | t2.loads y proyección P06 | UUID compartido, flota/chofer idénticos, capacidad y revisión; origen trazable | TI/logística; no reutilizar 2 registros sin clasificación |
| Stock inicial | acta/reconciliación física autorizada y fuente de inventario | lote/producto/variante/unidad/localización/ámbito, saldo físico, reserva y revisión de corte | almacén/funcional; sin fuente de apertura acreditada |
| Evidencias | almacenamiento privado autorizado y referencia verificable | acceso por operación y usuario, integridad, retención | R2 backlog; si evidencia obligatoria no está disponible, operación bloqueada |
## Corte y protección
1. Conservar T1 como fuente de consulta aprobada; sin DML en compras/rutas existentes. No habilitar scopes productivos por cambio masivo de literal SYNTHETIC_QA. Crear contrato explícito de ámbitos, origen/versionado y separación de datos sintéticos antes de ampliar CHECK/RLS/funciones.
2. Preflight de identidad y carga: detectar faltantes, duplicados, asignación vencida, chofer distinto, desactivación; no inferir reparación ni elevar Auxiliar a administrador. Resolver por procedimiento funcional existente.
3. Preparar manifiesto de apertura privado (UUID, scope, fuente/revisión, cantidad/unidad, permiso, evidencia/acta, responsable, fecha de corte, hash). Validar duplicidad, referencias, balances, expiración y reconciliación; dry run sin escribir. Ningún identificador real, token o datos de cliente en Git.
4. Aplicar únicamente lote aprobado e idempotente; rollback por release de aplicación y corte de nuevas escrituras. No borrar movimientos ya comprometidos ni restaurar toda la base compartida sin evaluación.
5. Activación general de usuarios autorizados en el mismo corte; no piloto. Si los datos, permisos o fuente están incompletos, denegar la operación y reportar causa, no usar simulador ni fallback.
## Decisión pendiente antes de materializar datos
Confirmar con funcional el origen definitivo de compras y pedidos (T1/SharePoint y versión), criterios de inclusión/estado, stock físico de apertura y responsables de cada permiso por operación. Los conteos no sustituyen estos insumos. No se modifica Supabase en esta entrega.

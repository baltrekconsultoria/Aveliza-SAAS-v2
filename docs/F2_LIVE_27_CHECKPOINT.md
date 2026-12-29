# F2-LIVE.27 — acceso y preparación de programación

Base c8a3ab5718a3a17c053f09602612b136e20a9f45, CI 47540824546 aprobado. La versión publicada sigue siendo 4b32538.

La navegación F2 ya exponía Compras, Grilla, Asignación y Pesadas para `administrator` y `net09_viewer`; ahora su regla de visibilidad tiene pruebas explícitas. Ver una pestaña no concede lectura ni escritura. El perfil `administrator` usa la ruta T1 P07 anterior; `net09_viewer` usa el lector mínimo NET-09. `T1SupplyContext`, `PurchaseBalanceConnected`, `Net09ReadCandidate` y el transporte mínimo NET-09 conservan restricciones al viewer: el verificador efectivo de NET-09 todavía exige ese perfil. La aplicación T1 local aislada también limita su entrada al viewer. No se ha ampliado ninguno de esos controles.

Data confirmó que P07 admite administradores activos según la política existente, sin prueba conectada de Alexis. El lector de stock restringe actualmente su identidad y requiere autorización propia. Compras v2 aún no está instalada; su propuesta requiere alcance individual y revisión de roles y revocación. No hay autorización de escritura implicada por ser administrador.

Se preparó un gestor local de ciclo de vida para futuras operaciones de programación: al cambiar jornada o invalidar sesión descarta respuestas tardías, solicita cambios con la revisión previamente leída y limpia el estado tras conflicto o denegación. No reintenta escrituras. Se utiliza junto con la frontera de identidad existente; sus interfaces no están conectadas a ningún backend ni declaran un DTO definitivo.

En el HMI del perfil conectado se aprovechó la columna vacía que quedaba en modo de enfoque cuando no se muestran las herramientas QA. La referencia R4a/R4b sigue requiriendo adaptación funcional; no se han habilitado pesadas físicas ni escritura. La comparación utiliza únicamente respuestas sintéticas con red externa bloqueada.

Pruebas focalizadas de navegación y ciclo de vida incluyen administrador y viewer, denegación, revisión obsoleta, jornada cambiada, respuesta tardía y ausencia de reintento. El HMI se comprobó en 1366 × 768 y 1920 × 1080, incluida anchura de la zona de contexto y ausencia de desplazamiento general. El CI ejecuta también las 47 pruebas sintéticas anteriores. Sin cambios de servicios ni despliegue.

Pendiente: contrato instalable de Compras v2 para la identidad administrativa, concesiones y prueba real de Alexis; contrato persistente de programación/ejecución y su integración; conciliación y recepción física; HMI R4a/R4b completo. Mantener el acceso y las operaciones no acreditadas deshabilitados.

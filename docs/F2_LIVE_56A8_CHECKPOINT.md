# F56A.8 — asignación manual y límites QA

Roberto confirmó «Por ahora que ellos asignen»: selección manual, sin motor automático. La demo montada continúa usando una línea ficticia y dos camiones; selección múltiple y M/H todavía no están disponibles en sus controles. La propuesta de compatibilidad no acredita correspondencias productivas.

La fixture PostgreSQL QA añade dos líneas T1, demandas independientes Cantidad/Macho/Hembra en JABAS, compatibilidad explícita versionada y límites ficticios de demanda, ruta y camión. El guardado QA toma el lock F56, revalida permisos sintéticos y versiones, suma la revisión vigente de otros programas y el lote propuesto, y rechaza excesos antes del escritor. Se prueban dos líneas y tres componentes, límite de demanda, ruta y camión, versiones obsoletas y rollback. La ruta HTTP distingue rechazo confirmado de resultado incierto. No son límites ni autorizaciones reales; T1 existente puede advertir sobreasignación y su regla productiva requiere decisión. No se ha certificado concurrencia con todas las vías externas.

La demo guarda distribución/asignación y recupera revisión/recibo; los ajustes, pesadas y tickets siguen solo en memoria. No se ha implementado captura física ni persistencia de tickets simulados. RLS/grants de la fixture son amplios y exclusivos de la base desechable, no instalar. P07/NET09 siguen sin habilitación confirmada; T1 routeLineId puede cambiar al eliminar y recrear líneas; falta vínculo estable comercial y validación server-side productiva.

Pruebas locales: PostgreSQL 18 fixture `F56A8_QA_LIMITS_PASS`, HTTP `F56A8_QA_HTTP_LIMITS_PASS`, transporte, TypeScript, demo en 1366×768 y 1920×1080 con 25/15+10 y capturas simuladas 8+4. Build aislado `F56A8-demo-3-20261212`; evidencia `F56A8-evidencia-20261212`. El CI PG17 debe verificarse por SHA. PRODUCTIVE cerrado; sin cambios alojados ni despliegue.

Para reanudar en este equipo, seguir `F2_LIVE_56A7_MOUNTED_QA.md`, sustituyendo el directorio del build por `F56A8-demo-3-20261212`. La base QA local ya contiene la fixture F56A.8 y debe mantenerse aislada en 127.0.0.1:58492; no usar datos reales.

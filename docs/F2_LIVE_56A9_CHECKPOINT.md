# F56A.9 — archivo QA de capturas y demostración

La demo de cuatro vistas conserva la selección manual. Se incorporó un archivo PostgreSQL separado de capturas SIMULADAS: registra identidad de evento, revisión y asignación, jabas, bruto, tara y fecha; el replay idéntico no duplica, un ID con contenido distinto se rechaza y un lote inválido revierte. Tras recargar, el operador puede recuperar las capturas en el HMI; las listas/tickets se reconstruyen como proyección en memoria de esas capturas, no existe un ticket independiente persistido. Al recuperar, nuevas lecturas quedan bloqueadas hasta revalidar la sesión de evaluación. No se crean referencias de pesada física ni movimientos P06. La fixture bloquea conservadoramente una revisión posterior a capturas archivadas.

La interfaz de programación continúa limitada a una demanda Cantidad/JABAS y una línea ficticia; selección múltiple y M/H solo están probados en el backend QA de F56A.8, no montados en pantalla. El modelo actual asocia la captura con el primer vínculo de una distribución: dividir una distribución entre rutas sin un vínculo de asignación a origen puede atribuir una captura a la ruta equivocada. Siguiente trabajo independiente: representar cada componente y ruta como distribución identificable, conservar el vínculo en cada asignación y recuperarlo en las cuatro vistas; después probar límites y concurrencia entre recursos. No presentar esta limitación como una dependencia de Roberto: la asignación manual ya fue confirmada.

Comando único en PowerShell desde este worktree (requiere PostgreSQL 18 y dependencias del proyecto ya instaladas):

```powershell
& .\scripts\qa\start-f56a9.ps1
```

El script comprueba el puerto 58492, crea una carpeta y clúster nuevos bajo el worktree, carga exclusivamente fixtures sintéticas y abre un servidor en `http://127.0.0.1:4186/`. No toca Supabase alojado ni instala migraciones productivas. Abrir esa URL, habilitar el permiso simulado, distribuir 25 jabas, asignar 15 a QA-A y 10 a QA-B, seleccionar la línea ficticia y guardar. Tras recargar se recupera la programación. Confirmar presencia simulada y capturar 8 y 4; salir de Modo Pesaje y pulsar «Archivar capturas simuladas QA». Tras recargar, pulsar «Recuperar capturas en HMI» para reconstruir las listas. Ctrl+C detiene el servidor y el clúster; los artefactos QA quedan conservados localmente. Cada arranque crea una instancia nueva; la persistencia probada corresponde a recargas dentro de la misma instancia.

Pruebas locales: PostgreSQL 18 aislado, archivo/lectura/replay y rechazo de duplicado modificado, rollback, protección tras captura, carrera de capacidad, navegador 1366×768 y 1920×1080, reconstrucción de 8+4 y arranque por un comando. Evidencia de las cuatro vistas y HMI: `F56A9-evidencia-20261212` fuera del repositorio. Los permisos amplios y la identidad de la fixture no son Auth/RLS productivos. No activar PRODUCTIVE ni usar datos reales.

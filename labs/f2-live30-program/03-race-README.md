# Carrera sintética de programación

Uso exclusivo con PostgreSQL 17 en clúster desechable propio y base nueva con `01-schema.sql` instalado. Se prohíbe el puerto 58474. El administrador debe poder crear roles sintéticos y usar `SET SESSION AUTHORIZATION`. El runner crea identidades, ámbito y una jornada de prueba; no es repetible en el mismo clúster porque los roles son globales. Mantener este laboratorio separado de servicios y datos reales.

```powershell
& .\03-race.ps1 -Port <puerto-propio> -Database f2_program_f30_qa4 -Admin <admin-sintetico> -Psql <ruta-a-psql.exe>
```

Una sesión guarda revisión cero y mantiene la transacción abierta. El runner comprueba que está en `PgSleep`; arranca otra sesión y exige observar espera por lock. La primera confirma; la segunda debe capturar `40001`. Se comprueban una sola revisión, registro, recibo y auditoría. Las salidas se conservan en un directorio temporal cuyo nombre se imprime. Si la coordinación no se observa a tiempo, la prueba falla y no produce un resultado favorable.

La prueba solo acredita esta competencia sobre la misma jornada en el esquema sintético. No prueba JWT, autorización real ni revocación concurrente: esta última requiere protocolo de locks compartido entre escritores y revocadores y una prueba independiente que confirme el orden de adquisición. No acredita API ni instalación productiva.

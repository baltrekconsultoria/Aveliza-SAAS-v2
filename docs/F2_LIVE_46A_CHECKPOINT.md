# F2-LIVE.46A — preparación de integración P07

Base `f1386e51e881745ee9bc81fd9f9b2613a6e731ed`, CI 47884932234. Gobernanza GOV-SIMPLIFY-01–05 recargada desde la candidata. No se han efectuado lecturas comerciales, intervenciones alojadas ni despliegues.

Se observó que `P07ProductivePage` ya exige scope `PRODUCTIVE`, pero el binding autenticado para comandos no lo propagaba. `persist07AuthenticatedBinding` ahora exige ese scope en el transporte y rechaza también `VITE_QA_MODE=true`; `persist07OperationalBinding` lo transmite. El canal sigue sin montar y deshabilitado por defecto. Esto no certifica el contrato real ni autoriza escritura: Data todavía no confirma que los snapshots y recibos productivos aporten el scope; si no lo hacen, el adaptador rechaza la respuesta y no debe activarse hasta acordar el contrato.

La prueba `persist07AuthenticatedScope.qa.ts` usa transporte y datos sintéticos: rechaza snapshots sin scope y con `SYNTHETIC_QA`, y acepta un snapshot `PRODUCTIVE` ficticio válido. La regresión de lectura conectada usa mocks, no credenciales ni servicios reales. La prueba se agrega al CI de candidata; no acredita permiso, inventario, persistencia o aceptación real.

Data informó que el contrato ampliado de P07 y sus permisos server-side siguen en preparación; NET-09 tiene ensayos PG17 sintéticos de concesiones y reversión, sin instalación. Siete migraciones alojadas siguen por conciliar en el frente correspondiente; no reaplicarlas ni modificar historia. La publicación y el bundle final requieren contrato, habilitación y aceptación aplicables, además de autorización expresa. P06/P07 permanecen sujetos a sus controles efectivos.

-- Reversion sin borrar datos: revoca los miembros, con lo que cada sesion vuelve a ser individual.
-- Las funciones reemplazadas se comportan como las anteriores cuando no hay miembros vigentes.
update f2_eval_private.day_members set revoked_at=clock_timestamp() where revoked_at is null;

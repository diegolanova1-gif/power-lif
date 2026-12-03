-- Fecha real en que el alumno hizo la sesión (puede diferir de completed_at si la cargó después).
-- completed_at sigue siendo el momento de carga: la racha se calcula con él, así que cargar tarde la pierde.
ALTER TABLE sets_log ADD COLUMN IF NOT EXISTS performed_on DATE;

UPDATE sets_log
   SET performed_on = (completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
 WHERE performed_on IS NULL;

ALTER TABLE sets_log
  ALTER COLUMN performed_on SET DEFAULT (timezone('America/Argentina/Buenos_Aires', now()))::date;

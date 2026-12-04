-- Guarda las series de un ejercicio en una sola transacción: upsert de las series,
-- borrado de las sobrantes y, si corresponde, del "no lo hice". Si algo falla no
-- queda nada a medias. SECURITY INVOKER: aplican las mismas policies RLS del alumno.
CREATE OR REPLACE FUNCTION save_exercise_sets(
  p_athlete_routine_id UUID,
  p_exercise_id UUID,
  p_week INT,
  p_day INT,
  p_extra_type TEXT,
  p_performed_on DATE,
  p_sets JSONB,
  p_clear_not_done BOOLEAN
) RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  INSERT INTO sets_log (
    athlete_id, athlete_routine_id, exercise_id, week, day, extra_type, performed_on,
    set_number, reps, duration_seconds, weight_kg, rpe, substituted_exercise_id
  )
  SELECT
    auth.uid(), p_athlete_routine_id, p_exercise_id, p_week, p_day, p_extra_type,
    COALESCE(p_performed_on, (timezone('America/Argentina/Buenos_Aires', now()))::date),
    s.set_number, s.reps, s.duration_seconds, s.weight_kg, s.rpe, s.substituted_exercise_id
  FROM jsonb_to_recordset(p_sets) AS s(
    set_number INT, reps INT, duration_seconds INT, weight_kg NUMERIC, rpe NUMERIC, substituted_exercise_id UUID
  )
  ON CONFLICT (athlete_routine_id, exercise_id, week, day, set_number) DO UPDATE SET
    athlete_id = EXCLUDED.athlete_id,
    extra_type = EXCLUDED.extra_type,
    performed_on = COALESCE(p_performed_on, sets_log.performed_on),
    reps = EXCLUDED.reps,
    duration_seconds = EXCLUDED.duration_seconds,
    weight_kg = EXCLUDED.weight_kg,
    rpe = EXCLUDED.rpe,
    substituted_exercise_id = EXCLUDED.substituted_exercise_id;

  DELETE FROM sets_log
   WHERE athlete_routine_id = p_athlete_routine_id
     AND exercise_id = p_exercise_id
     AND week = p_week
     AND day = p_day
     AND set_number > jsonb_array_length(p_sets);

  IF p_clear_not_done THEN
    DELETE FROM exercise_feedback
     WHERE athlete_routine_id = p_athlete_routine_id
       AND exercise_id = p_exercise_id
       AND week = p_week
       AND day = p_day
       AND reason = 'not_done';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION save_exercise_sets(UUID, UUID, INT, INT, TEXT, DATE, JSONB, BOOLEAN) TO authenticated;

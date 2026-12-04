-- El alumno puede actualizar sus filas (RLS exercise_feedback_athlete_all / skipped_days_athlete_update),
-- pero no debe poder escribir la respuesta ni marcar revisado: eso es del coach.
-- Permitido: volver reviewed_at a NULL (al editar una observación vuelve a pendiente).
-- Un coach que también sea el alumno de la fila queda exento por la comprobación de coach_athletes.

CREATE OR REPLACE FUNCTION guard_athlete_exercise_feedback()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND auth.uid() = OLD.athlete_id
     AND NOT EXISTS (SELECT 1 FROM coach_athletes WHERE coach_id = auth.uid() AND athlete_id = OLD.athlete_id)
  THEN
    IF NEW.coach_reply IS DISTINCT FROM OLD.coach_reply THEN
      RAISE EXCEPTION 'El alumno no puede modificar la respuesta del coach' USING ERRCODE = '42501';
    END IF;
    IF NEW.reviewed_at IS NOT NULL AND NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
      RAISE EXCEPTION 'El alumno no puede marcar la observación como revisada' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS exercise_feedback_guard_athlete ON exercise_feedback;
CREATE TRIGGER exercise_feedback_guard_athlete
  BEFORE UPDATE ON exercise_feedback
  FOR EACH ROW EXECUTE FUNCTION guard_athlete_exercise_feedback();

CREATE OR REPLACE FUNCTION guard_athlete_skipped_days()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND auth.uid() = OLD.athlete_id
     AND NOT EXISTS (SELECT 1 FROM coach_athletes WHERE coach_id = auth.uid() AND athlete_id = OLD.athlete_id)
     AND NEW.reviewed_at IS NOT NULL
     AND NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
  THEN
    RAISE EXCEPTION 'El alumno no puede marcar el día como revisado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS skipped_days_guard_athlete ON skipped_days;
CREATE TRIGGER skipped_days_guard_athlete
  BEFORE UPDATE ON skipped_days
  FOR EACH ROW EXECUTE FUNCTION guard_athlete_skipped_days();

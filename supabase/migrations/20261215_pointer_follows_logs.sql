-- 2026-12-15: el puntero current_week/current_day sigue a lo registrado (UX-023).
--
-- Bug: advance_athlete_routine() solo avanzaba si la serie era EXACTAMENTE del
-- día del puntero. Si el alumno empieza la semana siguiente antes de cerrar la
-- actual (flujo permitido por enforce_session_order) o deja un día a medias,
-- el puntero quedaba clavado para siempre (ej.: puntero semana 7, alumno en 10).
-- Además leía routines.structure en vez del snapshot athlete_routines.structure
-- (vigente desde 20261018).
--
-- Ahora:
--   1. Registrar una sesión POSTERIOR al puntero mueve el puntero a esa sesión.
--   2. Si esa sesión quedó tocada entera (1 set o "no lo hice" por ejercicio),
--      avanza al día siguiente / semana siguiente / termina, como antes.
--   3. Sesiones anteriores al puntero (corregir algo viejo) no lo mueven.
--   4. Series freeform no mueven el puntero.
--   5. Backfill: arregla los punteros ya trabados.
--
-- Idempotente. Revisar antes de correr el backfill (paso 5) con la consulta de vista previa.

-- ---------------------------------------------------------------------
-- Vista previa (correr sola, NO modifica nada): qué rutinas activas tienen
-- registrado algo más adelante que su puntero.
-- ---------------------------------------------------------------------
-- SELECT a.id, p.full_name, a.current_week, a.current_day, l.week AS last_week, l.day AS last_day
--   FROM athlete_routines a
--   JOIN profiles p ON p.id = a.athlete_id
--   JOIN LATERAL (
--     SELECT s.week, s.day FROM sets_log s
--      WHERE s.athlete_routine_id = a.id AND s.extra_type IS DISTINCT FROM 'freeform'
--      ORDER BY s.week DESC, s.day DESC LIMIT 1
--   ) l ON TRUE
--  WHERE a.status = 'active'
--    AND (l.week, l.day) > (a.current_week, a.current_day);

-- ---------------------------------------------------------------------
-- 1. Helper: avanza el puntero de una rutina a partir de una sesión (semana, día)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_pointer_from(p_ar_id UUID, p_week INT, p_day INT)
RETURNS VOID AS $$
DECLARE
  ar RECORD;
  week_schedule JSONB;
  exercises_in_day INT;
  all_touched BOOLEAN;
  next_day INT;
  first_day INT;
  total_weeks INT;
BEGIN
  SELECT a.id, a.current_week, a.current_day, COALESCE(a.structure, r.structure) AS structure
    INTO ar
    FROM athlete_routines a
    LEFT JOIN routines r ON r.id = a.routine_id
   WHERE a.id = p_ar_id AND a.status = 'active';

  IF NOT FOUND OR ar.structure IS NULL OR (p_week, p_day) < (ar.current_week, ar.current_day) THEN
    RETURN;
  END IF;

  -- Sesión posterior al puntero: el puntero la alcanza
  IF (p_week, p_day) > (ar.current_week, ar.current_day) THEN
    UPDATE athlete_routines SET current_week = p_week, current_day = p_day WHERE id = ar.id;
  END IF;

  week_schedule := COALESCE(
    (SELECT p->'schedule'
       FROM jsonb_array_elements(COALESCE(ar.structure->'week_plans', '[]'::JSONB)) p
      WHERE (p->>'week')::INT = p_week
      LIMIT 1),
    ar.structure->'schedule'
  );

  SELECT COUNT(*) INTO exercises_in_day
    FROM jsonb_array_elements(week_schedule) d,
         jsonb_array_elements(d->'exercises') e
   WHERE (d->>'day')::INT = p_day;

  IF exercises_in_day = 0 THEN
    RETURN;
  END IF;

  -- Cada ejercicio del día con al menos 1 set o marcado "no lo hice" = día resuelto
  SELECT NOT EXISTS (
    SELECT 1
      FROM jsonb_array_elements(week_schedule) d,
           jsonb_array_elements(d->'exercises') e
     WHERE (d->>'day')::INT = p_day
       AND NOT EXISTS (
         SELECT 1 FROM sets_log s
          WHERE s.athlete_routine_id = p_ar_id
            AND s.week = p_week AND s.day = p_day
            AND s.exercise_id = (e->>'exercise_id')::UUID
       )
       AND NOT EXISTS (
         SELECT 1 FROM exercise_feedback f
          WHERE f.athlete_routine_id = p_ar_id
            AND f.week = p_week AND f.day = p_day
            AND f.exercise_id = (e->>'exercise_id')::UUID
            AND f.reason = 'not_done'
       )
  ) INTO all_touched;

  IF NOT all_touched THEN
    RETURN;
  END IF;

  SELECT MIN((d->>'day')::INT) INTO next_day
    FROM jsonb_array_elements(ar.structure->'schedule') d
   WHERE (d->>'day')::INT > p_day;

  total_weeks := COALESCE((ar.structure->>'weeks')::INT, 1);

  IF next_day IS NOT NULL THEN
    UPDATE athlete_routines SET current_week = p_week, current_day = next_day WHERE id = ar.id;
  ELSIF p_week < total_weeks THEN
    SELECT MIN((d->>'day')::INT) INTO first_day
      FROM jsonb_array_elements(ar.structure->'schedule') d;
    UPDATE athlete_routines SET current_week = p_week + 1, current_day = first_day WHERE id = ar.id;
  ELSE
    UPDATE athlete_routines SET status = 'completed' WHERE id = ar.id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- SECURITY DEFINER: que nadie lo llame por RPC para mover punteros ajenos.
-- Solo lo usan los triggers (corren como dueño de la función).
REVOKE ALL ON FUNCTION public.advance_pointer_from(UUID, INT, INT) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Trigger: misma función para sets_log y exercise_feedback
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_athlete_routine()
RETURNS TRIGGER AS $$
BEGIN
  -- Ejercicios libres no son progresión de la rutina
  IF TG_TABLE_NAME = 'sets_log' AND (to_jsonb(NEW)->>'extra_type') = 'freeform' THEN
    RETURN NEW;
  END IF;

  PERFORM public.advance_pointer_from(NEW.athlete_routine_id, NEW.week, NEW.day);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Los triggers existentes (sets_log_advance_routine, exercise_feedback_advance_routine)
-- ya apuntan a advance_athlete_routine(): no hace falta recrearlos.

-- ---------------------------------------------------------------------
-- 3. Backfill: alinear punteros trabados con la última sesión registrada
-- ---------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (s.athlete_routine_id) s.athlete_routine_id, s.week, s.day
      FROM sets_log s
      JOIN athlete_routines a ON a.id = s.athlete_routine_id
     WHERE a.status = 'active'
       AND s.extra_type IS DISTINCT FROM 'freeform'
     ORDER BY s.athlete_routine_id, s.week DESC, s.day DESC
  LOOP
    PERFORM public.advance_pointer_from(r.athlete_routine_id, r.week, r.day);
  END LOOP;
END $$;

-- 2026-12-15: una sola definición de "sesión resuelta" para avance y orden.
--
-- Problema: dos reglas con criterios distintos.
--   - Avance (advance_pointer_from): día resuelto = cada ejercicio con >= 1 set
--     o marcado "no lo hice" (decisiones 20261108 y 20261209).
--   - Orden (enforce_session_order): exigía el 100% de las series y no contaba
--     "no lo hice". Resultado: el puntero pasaba al día siguiente pero registrarlo
--     daba "Completá primero la sesión del día...".
--   - Además enforce_session_order leía routines.structure en vez del snapshot
--     athlete_routines.structure (vigente desde 20261018).
--
-- Ahora ambas usan session_resolved(): no pueden volver a divergir.
-- Requiere 20261215_pointer_follows_logs.sql. Idempotente.

-- ---------------------------------------------------------------------
-- 1. Fuente única: ¿la sesión (semana, día) de esta rutina está resuelta?
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.session_resolved(p_ar_id UUID, p_week INT, p_day INT)
RETURNS BOOLEAN AS $$
DECLARE
  s JSONB;
  week_schedule JSONB;
BEGIN
  SELECT COALESCE(a.structure, r.structure) INTO s
    FROM athlete_routines a
    LEFT JOIN routines r ON r.id = a.routine_id
   WHERE a.id = p_ar_id;

  IF s IS NULL THEN
    RETURN TRUE;
  END IF;

  week_schedule := COALESCE(
    (SELECT p->'schedule'
       FROM jsonb_array_elements(COALESCE(s->'week_plans', '[]'::JSONB)) p
      WHERE (p->>'week')::INT = p_week
      LIMIT 1),
    s->'schedule'
  );

  RETURN NOT EXISTS (
    SELECT 1
      FROM jsonb_array_elements(week_schedule) d,
           jsonb_array_elements(d->'exercises') e
     WHERE (d->>'day')::INT = p_day
       AND NOT EXISTS (
         SELECT 1 FROM sets_log sl
          WHERE sl.athlete_routine_id = p_ar_id
            AND sl.week = p_week AND sl.day = p_day
            AND sl.exercise_id = (e->>'exercise_id')::UUID
       )
       AND NOT EXISTS (
         SELECT 1 FROM exercise_feedback f
          WHERE f.athlete_routine_id = p_ar_id
            AND f.week = p_week AND f.day = p_day
            AND f.exercise_id = (e->>'exercise_id')::UUID
            AND f.reason = 'not_done'
       )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.session_resolved(UUID, INT, INT) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Avance: misma lógica que 20261215_pointer_follows_logs, usando session_resolved
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_pointer_from(p_ar_id UUID, p_week INT, p_day INT)
RETURNS VOID AS $$
DECLARE
  ar RECORD;
  week_schedule JSONB;
  exercises_in_day INT;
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

  IF exercises_in_day = 0 OR NOT public.session_resolved(p_ar_id, p_week, p_day) THEN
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

REVOKE ALL ON FUNCTION public.advance_pointer_from(UUID, INT, INT) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Orden: snapshot + session_resolved (mismo criterio que el avance)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_session_order()
RETURNS TRIGGER AS $$
DECLARE
  structure JSONB;
  week_schedule JSONB;
  earlier_day INT;
BEGIN
  IF NEW.extra_type = 'freeform' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(a.structure, r.structure) INTO structure
    FROM athlete_routines a
    LEFT JOIN routines r ON r.id = a.routine_id
   WHERE a.id = NEW.athlete_routine_id;

  IF structure IS NULL THEN
    RETURN NEW;
  END IF;

  week_schedule := COALESCE(
    (SELECT p->'schedule'
       FROM jsonb_array_elements(COALESCE(structure->'week_plans', '[]'::JSONB)) p
      WHERE (p->>'week')::INT = NEW.week
      LIMIT 1),
    structure->'schedule'
  );

  -- Días anteriores de la MISMA semana (empezar la semana siguiente antes es un flujo permitido)
  FOR earlier_day IN
    SELECT (d->>'day')::INT FROM jsonb_array_elements(week_schedule) d
     WHERE (d->>'day')::INT < NEW.day
     ORDER BY 1
  LOOP
    IF NOT public.session_resolved(NEW.athlete_routine_id, NEW.week, earlier_day) THEN
      RAISE EXCEPTION 'Completá primero la sesión del día % de esta semana antes de registrar el día %', earlier_day, NEW.day
        USING ERRCODE = '23514';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Triggers existentes (sets_log_enforce_order, sets_log_advance_routine,
-- exercise_feedback_advance_routine) ya apuntan a estas funciones: no se recrean.

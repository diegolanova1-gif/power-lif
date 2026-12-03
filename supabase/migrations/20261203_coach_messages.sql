-- 2026-12-03: Mensajes del coach al alumno (respuestas a observaciones + devoluciones de día/semana).
-- day NULL = devolución de toda la semana. feedback_id = respuesta a una observación puntual.
-- Idempotente.

CREATE TABLE IF NOT EXISTS coach_messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  coach_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  athlete_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  athlete_routine_id uuid REFERENCES athlete_routines(id) ON DELETE CASCADE,
  week int CHECK (week IS NULL OR week >= 1),
  day int CHECK (day IS NULL OR day BETWEEN 1 AND 7),
  exercise_id uuid REFERENCES exercises(id) ON DELETE SET NULL,
  feedback_id uuid UNIQUE REFERENCES exercise_feedback(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE INDEX IF NOT EXISTS coach_messages_athlete_idx ON coach_messages (athlete_id, created_at DESC);
CREATE INDEX IF NOT EXISTS coach_messages_unread_idx ON coach_messages (athlete_id) WHERE read_at IS NULL;

ALTER TABLE coach_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coach_messages_athlete_select" ON coach_messages;
CREATE POLICY "coach_messages_athlete_select" ON coach_messages
  FOR SELECT USING (athlete_id = auth.uid());

DROP POLICY IF EXISTS "coach_messages_coach_select" ON coach_messages;
CREATE POLICY "coach_messages_coach_select" ON coach_messages
  FOR SELECT USING (coach_id = auth.uid());

DROP POLICY IF EXISTS "coach_messages_coach_insert" ON coach_messages;
CREATE POLICY "coach_messages_coach_insert" ON coach_messages
  FOR INSERT WITH CHECK (
    coach_id = auth.uid()
    AND athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

DROP POLICY IF EXISTS "coach_messages_coach_update" ON coach_messages;
CREATE POLICY "coach_messages_coach_update" ON coach_messages
  FOR UPDATE USING (coach_id = auth.uid()) WITH CHECK (
    coach_id = auth.uid()
    AND athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

DROP POLICY IF EXISTS "coach_messages_coach_delete" ON coach_messages;
CREATE POLICY "coach_messages_coach_delete" ON coach_messages
  FOR DELETE USING (coach_id = auth.uid());

-- El alumno solo puede marcar como leídos sus mensajes (no editar el texto)
CREATE OR REPLACE FUNCTION mark_coach_messages_read()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE coach_messages SET read_at = now() WHERE athlete_id = auth.uid() AND read_at IS NULL;
$$;

REVOKE ALL ON FUNCTION mark_coach_messages_read() FROM public, anon;
GRANT EXECUTE ON FUNCTION mark_coach_messages_read() TO authenticated;

-- Respuestas ya escritas antes de esta migración: le llegan al alumno como no leídas
INSERT INTO coach_messages (coach_id, athlete_id, athlete_routine_id, week, day, exercise_id, feedback_id, body, created_at, updated_at)
SELECT ca.coach_id, f.athlete_id, f.athlete_routine_id, f.week, f.day, f.exercise_id, f.id, f.coach_reply,
       COALESCE(f.reviewed_at, f.updated_at), COALESCE(f.reviewed_at, f.updated_at)
FROM exercise_feedback f
JOIN LATERAL (SELECT coach_id FROM coach_athletes WHERE athlete_id = f.athlete_id LIMIT 1) ca ON true
WHERE f.coach_reply IS NOT NULL AND char_length(f.coach_reply) BETWEEN 1 AND 2000
ON CONFLICT (feedback_id) DO NOTHING;

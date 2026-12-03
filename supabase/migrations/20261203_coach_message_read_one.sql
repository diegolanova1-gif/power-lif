-- 2026-12-03: el alumno marca como leído un mensaje puntual al abrirlo (no todos juntos).
-- Idempotente.

CREATE OR REPLACE FUNCTION mark_coach_message_read(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE coach_messages SET read_at = now() WHERE id = p_id AND athlete_id = auth.uid() AND read_at IS NULL;
$$;

REVOKE ALL ON FUNCTION mark_coach_message_read(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION mark_coach_message_read(uuid) TO authenticated;

DROP FUNCTION IF EXISTS mark_coach_messages_read();

-- An athlete may only log sets against their own athlete_routines row; otherwise a
-- leaked athlete_routine_id lets them advance someone else's program through the
-- SECURITY DEFINER advance_athlete_routine trigger.
DROP POLICY IF EXISTS "sets_log_athlete_all" ON sets_log;
CREATE POLICY "sets_log_athlete_all" ON sets_log
  FOR ALL USING (athlete_id = auth.uid())
  WITH CHECK (
    athlete_id = auth.uid()
    AND (
      athlete_routine_id IS NULL
      OR athlete_routine_id IN (SELECT id FROM athlete_routines WHERE athlete_id = auth.uid())
    )
  );

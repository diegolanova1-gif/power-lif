-- 2026-11-29: "No entrené" — el alumno marca un día pautado como no realizado, con motivo opcional.
-- Idempotente.

CREATE TABLE IF NOT EXISTS skipped_days (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  athlete_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  athlete_routine_id uuid NOT NULL REFERENCES athlete_routines(id) ON DELETE CASCADE,
  week int NOT NULL CHECK (week >= 1),
  day int NOT NULL CHECK (day BETWEEN 1 AND 7),
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  UNIQUE (athlete_routine_id, week, day)
);

ALTER TABLE skipped_days ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE skipped_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "skipped_days_athlete_select" ON skipped_days;
CREATE POLICY "skipped_days_athlete_select" ON skipped_days
  FOR SELECT USING (athlete_id = auth.uid());

DROP POLICY IF EXISTS "skipped_days_athlete_insert" ON skipped_days;
CREATE POLICY "skipped_days_athlete_insert" ON skipped_days
  FOR INSERT WITH CHECK (
    athlete_id = auth.uid()
    AND athlete_routine_id IN (SELECT id FROM athlete_routines WHERE athlete_id = auth.uid())
  );

DROP POLICY IF EXISTS "skipped_days_athlete_update" ON skipped_days;
CREATE POLICY "skipped_days_athlete_update" ON skipped_days
  FOR UPDATE USING (athlete_id = auth.uid()) WITH CHECK (athlete_id = auth.uid());

DROP POLICY IF EXISTS "skipped_days_athlete_delete" ON skipped_days;
CREATE POLICY "skipped_days_athlete_delete" ON skipped_days
  FOR DELETE USING (athlete_id = auth.uid());

DROP POLICY IF EXISTS "skipped_days_coach_select" ON skipped_days;
CREATE POLICY "skipped_days_coach_select" ON skipped_days
  FOR SELECT USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

DROP POLICY IF EXISTS "skipped_days_coach_update" ON skipped_days;
CREATE POLICY "skipped_days_coach_update" ON skipped_days
  FOR UPDATE USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  ) WITH CHECK (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

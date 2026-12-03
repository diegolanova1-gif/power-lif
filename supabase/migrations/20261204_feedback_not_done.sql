-- Nuevo motivo: el alumno marca "No lo hice" en un ejercicio y deja el porqué en la observación.

ALTER TABLE exercise_feedback DROP CONSTRAINT IF EXISTS exercise_feedback_reason_check;
ALTER TABLE exercise_feedback ADD CONSTRAINT exercise_feedback_reason_check
  CHECK (reason IN ('pain', 'fatigue', 'reps_incomplete', 'other', 'not_done'));

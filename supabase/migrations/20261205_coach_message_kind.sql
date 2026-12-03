-- Avisos automáticos del sistema al alumno (ej. 'new_week' cuando el coach agrega semanas a su rutina).
-- kind NULL = mensaje escrito por el coach. Idempotente.

ALTER TABLE coach_messages ADD COLUMN IF NOT EXISTS kind text CHECK (kind IS NULL OR kind IN ('new_week'));

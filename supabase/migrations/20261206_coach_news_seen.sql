-- Noticias del dashboard que el coach ya abrió (sincronizado entre dispositivos). Idempotente.

CREATE TABLE IF NOT EXISTS coach_news_seen (
  coach_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  news_id TEXT NOT NULL,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (coach_id, news_id)
);

ALTER TABLE coach_news_seen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coach_news_seen_own" ON coach_news_seen;
CREATE POLICY "coach_news_seen_own" ON coach_news_seen
  FOR ALL USING (coach_id = auth.uid()) WITH CHECK (coach_id = auth.uid());

-- Limpieza: lo visto hace más de 30 días ya no sirve (las noticias duran 7)
DELETE FROM coach_news_seen WHERE seen_at < now() - interval '30 days';

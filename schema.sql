-- Taranga Radio privacy-first aggregate analytics
CREATE TABLE IF NOT EXISTS daily_metrics (
  day TEXT NOT NULL,
  platform TEXT NOT NULL CHECK(platform IN ('web','android')),
  metric TEXT NOT NULL,
  dimension TEXT NOT NULL DEFAULT '',
  value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, platform, metric, dimension)
);
CREATE INDEX IF NOT EXISTS idx_daily_metrics_day ON daily_metrics(day);

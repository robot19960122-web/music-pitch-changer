CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS shipsite_events_occurred_at ON shipsite_events(occurred_at);

CREATE TABLE IF NOT EXISTS shipsite_event_limits (
  source TEXT NOT NULL,
  minute INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  PRIMARY KEY (source, minute)
);
CREATE INDEX IF NOT EXISTS shipsite_event_limits_minute ON shipsite_event_limits(minute);

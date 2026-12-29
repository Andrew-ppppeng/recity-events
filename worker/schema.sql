CREATE TABLE IF NOT EXISTS inbox (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('event','claim')),
  city TEXT NOT NULL,
  venue TEXT NOT NULL,
  payload TEXT NOT NULL,
  contact TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS moderation ON inbox(status,created);

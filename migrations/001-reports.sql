CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  display_name TEXT NOT NULL,
  options TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE contents (
  id TEXT PRIMARY KEY,
  identity_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('zh', 'en', 'und')),
  date TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  current_observation_id TEXT REFERENCES observations(id),
  completeness TEXT NOT NULL CHECK (completeness IN ('complete', 'partial'))
) STRICT;

CREATE TABLE observations (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL REFERENCES contents(id),
  source_id TEXT NOT NULL REFERENCES sources(id),
  source_url TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  archive_path TEXT NOT NULL,
  raw_format TEXT NOT NULL CHECK (raw_format IN ('markdown', 'json')),
  UNIQUE (content_id, source_id, source_url, content_hash)
) STRICT;

CREATE INDEX contents_by_kind_date ON contents (kind, date DESC, id);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL UNIQUE,
  source_website TEXT NOT NULL DEFAULT '',
  screenshot_key TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  cuisine TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT '',
  total_minutes INTEGER,
  servings INTEGER,
  tags TEXT NOT NULL DEFAULT '[]',
  search_text TEXT NOT NULL DEFAULT '',
  recipe_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS recipes_imported_at_idx ON recipes(imported_at DESC);
CREATE INDEX IF NOT EXISTS recipes_category_idx ON recipes(category);
CREATE INDEX IF NOT EXISTS recipes_cuisine_idx ON recipes(cuisine);
CREATE INDEX IF NOT EXISTS recipes_total_minutes_idx ON recipes(total_minutes);

CREATE TABLE IF NOT EXISTS import_attempts (
  id TEXT PRIMARY KEY,
  source_url TEXT NOT NULL,
  source_website TEXT NOT NULL DEFAULT '',
  screenshot_key TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  recipe_id TEXT
);

CREATE INDEX IF NOT EXISTS import_attempts_captured_at_idx ON import_attempts(captured_at DESC);

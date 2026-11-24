-- Vocabulary Platform Initial Schema (SQLite & Cloudflare D1 compatible)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#5B8C99',
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  is_active INTEGER NOT NULL DEFAULT 1,
  unit_size_pref INTEGER NOT NULL DEFAULT 25,
  speech_accent TEXT NOT NULL DEFAULT 'en-US',
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invite_codes (
  code TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 50,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS decks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  exam TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL,
  word_count INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS deck_chunks (
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  etag TEXT NOT NULL,
  PRIMARY KEY (deck_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS user_deck_state (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  round1_cursor INTEGER NOT NULL DEFAULT 0,
  round1_completed_at INTEGER,
  screen_round INTEGER NOT NULL DEFAULT 1,
  screen_seed INTEGER NOT NULL DEFAULT 0,
  unit_size INTEGER NOT NULL DEFAULT 25,
  rebalanced_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, deck_id)
);

CREATE TABLE IF NOT EXISTS user_word_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  word_id TEXT NOT NULL,
  status TEXT NOT NULL,
  known_streak INTEGER NOT NULL DEFAULT 0,
  last_sweep_at INTEGER NOT NULL,
  unit_seq INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  wrong_count INTEGER NOT NULL DEFAULT 1,
  review_count INTEGER NOT NULL DEFAULT 0,
  marked_at INTEGER NOT NULL,
  mastered_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, deck_id, word_id)
);

CREATE INDEX IF NOT EXISTS idx_uwp_user_deck_status ON user_word_progress(user_id, deck_id, status);

CREATE TABLE IF NOT EXISTS user_presence (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_seen_at INTEGER NOT NULL,
  activity_type TEXT NOT NULL DEFAULT 'idle',
  current_deck_id TEXT,
  current_detail TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS daily_study_stats (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_ymd TEXT NOT NULL,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  screened_delta INTEGER NOT NULL DEFAULT 0,
  marked_unknown_delta INTEGER NOT NULL DEFAULT 0,
  mastered_delta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date_ymd)
);

INSERT OR IGNORE INTO app_settings (key, value) VALUES ('registration_mode', 'invite_only');
INSERT OR IGNORE INTO app_settings (key, value) VALUES ('min_sweep_interval_hours', '3');

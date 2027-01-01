export const CURRENT_SCHEMA_VERSION = 1;
export const CURRENT_CORE_SEED_VERSION = 1;

export const DEFAULT_SETTINGS_ENTRIES: ReadonlyArray<readonly [string, string]> = [
  ['daily_new_limit', '10'],
  ['mountain_group_size', '15'],
  ['mountain_sync_sm2', 'true'],
  ['theme', 'system'],
  ['one_word_front_mode', 'meaning'],
  ['schema_version', String(CURRENT_SCHEMA_VERSION)],
  ['core_seed_version', '0'],
  ['tts_language', 'en-US'],
  ['tts_rate', '0.9'],
];

export const PRAGMA_INIT_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
`;

export const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS vocab (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  serial TEXT NOT NULL,
  serial_num INTEGER NOT NULL,
  letter TEXT NOT NULL,
  word TEXT NOT NULL,
  word_normalized TEXT NOT NULL UNIQUE,
  meaning_en TEXT NOT NULL DEFAULT '',
  meaning_bn TEXT NOT NULL DEFAULT '',
  synonyms_json TEXT NOT NULL DEFAULT '[]',
  antonyms_json TEXT NOT NULL DEFAULT '[]',
  examples_json TEXT NOT NULL DEFAULT '[]',
  category TEXT NOT NULL DEFAULT 'Editorial',
  source TEXT,
  year TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'learning', 'mastered')),
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  due_at TEXT,
  last_reviewed_at TEXT,
  lapses INTEGER NOT NULL DEFAULT 0,
  is_leech INTEGER NOT NULL DEFAULT 0 CHECK (is_leech IN (0, 1)),
  first_learned_at TEXT,
  mountain_group INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vocab_status_serial ON vocab (status, serial_num);
CREATE INDEX IF NOT EXISTS idx_vocab_status_due ON vocab (status, due_at);
CREATE INDEX IF NOT EXISTS idx_vocab_mountain_learned ON vocab (mountain_group, first_learned_at);
CREATE INDEX IF NOT EXISTS idx_vocab_letter ON vocab (letter);
CREATE INDEX IF NOT EXISTS idx_vocab_category ON vocab (category);
CREATE INDEX IF NOT EXISTS idx_vocab_leech ON vocab (is_leech);

CREATE TABLE IF NOT EXISTS review_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vocab_id INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('sm2', 'mountain', 'quiz')),
  rating TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  FOREIGN KEY (vocab_id) REFERENCES vocab(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_review_logs_vocab_id ON review_logs (vocab_id);
CREATE INDEX IF NOT EXISTS idx_review_logs_reviewed_at ON review_logs (reviewed_at);

CREATE TABLE IF NOT EXISTS mountain_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_date TEXT NOT NULL,
  mountain_group INTEGER NOT NULL,
  total_words INTEGER NOT NULL DEFAULT 0,
  knew_count INTEGER NOT NULL DEFAULT 0,
  forgot_count INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL,
  UNIQUE (session_date, mountain_group)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

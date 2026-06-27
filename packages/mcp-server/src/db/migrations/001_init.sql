-- Nutrition Agent: Initial Schema
-- All user data stays local — this DB never leaves the device

CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY DEFAULT 'me',
  age INTEGER,
  weight_kg REAL,
  height_cm REAL,
  goal TEXT CHECK(goal IN ('recomposition','cut','bulk','maintain','longevity')),
  training_days TEXT,           -- JSON array e.g. '["monday","wednesday","friday"]'
  sleep_start TEXT,             -- "22:30"
  sleep_end TEXT,               -- "06:30"
  dietary_restrictions TEXT,    -- JSON array
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  calories REAL,
  meal_type TEXT CHECK(meal_type IN ('breakfast','lunch','dinner','snack','post_workout')),
  logged_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS training_sessions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('strength','cardio','hiit','mobility','sport')),
  duration_minutes INTEGER NOT NULL,
  intensity TEXT CHECK(intensity IN ('low','moderate','high')),
  calories_burned REAL,
  logged_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS physiological_state (
  id TEXT PRIMARY KEY DEFAULT 'current',
  digestion_state TEXT CHECK(digestion_state IN (
    'fasted','stable','processing_light','processing_heavy','insulin_window','post_workout'
  )),
  last_meal_at TEXT,
  last_meal_protein_g REAL,
  last_meal_carbs_g REAL,
  last_training_at TEXT,
  last_training_type TEXT,
  daily_protein_g REAL DEFAULT 0,
  daily_carbs_g REAL DEFAULT 0,
  daily_fat_g REAL DEFAULT 0,
  daily_calories REAL DEFAULT 0,
  budget_reset_at TEXT,         -- resets at midnight
  hrv_today REAL,
  sleep_hours_last REAL,
  recovery_status TEXT CHECK(recovery_status IN ('high','moderate','low'))
);

CREATE TABLE IF NOT EXISTS daily_log (
  date TEXT PRIMARY KEY,        -- "2026-06-27"
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  calories REAL,
  training_done INTEGER DEFAULT 0,
  sleep_hours REAL,
  hrv REAL,
  weight_kg REAL,
  notes TEXT
);

-- Seed default physiological state row
INSERT OR IGNORE INTO physiological_state (id) VALUES ('current');

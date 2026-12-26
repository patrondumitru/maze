-- 001_initial.sql — LED Matrix Maze initial schema (P2-01).
--
-- Tables: users, solo_runs, match_results, user_progress.
-- The _migrations tracking table is created by migrate.js, not here.

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         TEXT UNIQUE,              -- nullable until email verified
  google_id     TEXT UNIQUE,              -- OAuth subject
  apple_id      TEXT UNIQUE,              -- Apple Sign-In subject
  display_name  TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE solo_runs (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id),
  seed       BIGINT NOT NULL,             -- maze seed (for replay verification)
  level      INT NOT NULL,
  difficulty TEXT NOT NULL,
  cols       INT NOT NULL,
  rows       INT NOT NULL,
  moves      INT NOT NULL,
  time_ms    INT NOT NULL,
  score      INT NOT NULL,
  move_list  TEXT,                         -- JSON array of directions for replay
  verified   BOOLEAN DEFAULT FALSE,       -- set true after server-side replay
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_solo_runs_user  ON solo_runs(user_id);
CREATE INDEX idx_solo_runs_score ON solo_runs(score DESC);

CREATE TABLE match_results (
  id         SERIAL PRIMARY KEY,
  room_code  TEXT NOT NULL,
  round      INT NOT NULL,
  user_id    INT REFERENCES users(id),    -- nullable for anonymous guests
  placement  INT NOT NULL,
  moves      INT NOT NULL,
  score      INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_progress (
  user_id          INT PRIMARY KEY REFERENCES users(id),
  max_level        INT NOT NULL DEFAULT 1,
  total_score      BIGINT NOT NULL DEFAULT 0,
  games_played     INT NOT NULL DEFAULT 0,
  unlocked_themes  TEXT[] DEFAULT '{}',   -- cosmetic unlock IDs
  unlocked_skins   TEXT[] DEFAULT '{}',
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

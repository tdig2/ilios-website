-- Ilios intake submissions store.
-- Run once against the D1 database bound as "DB" to the Pages project.

CREATE TABLE IF NOT EXISTS submissions (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at         TEXT    NOT NULL,
  project_type       TEXT    NOT NULL,
  state              TEXT    NOT NULL,
  county             TEXT,
  description        TEXT,
  budget             TEXT    NOT NULL,
  timeline           TEXT    NOT NULL,
  primary_constraint TEXT    NOT NULL,
  prior_convos       TEXT    NOT NULL,
  name               TEXT    NOT NULL,
  email              TEXT    NOT NULL,
  phone              TEXT,
  user_agent         TEXT,
  ip                 TEXT
);

CREATE INDEX IF NOT EXISTS idx_submissions_created_at ON submissions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_email      ON submissions (email);
CREATE INDEX IF NOT EXISTS idx_submissions_state      ON submissions (state);

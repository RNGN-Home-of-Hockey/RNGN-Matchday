-- «Обратная связь» (the owner, 2026-12-26): what people write from any screen of the app, a guest without a sign-in too.
--   app_feedback             the message itself, kept whatever happens to the bot. telegram_user_id is NULL for a guest;
--                            login: 'ok' signed in · 'guest' · 'failed' a sign-in was there and the server did not accept it
--                            client_key: random, one per written text: a second try after a lost answer does not make a second message
--                            client_hash: a keyed hash of the address of a guest, only for the limits; wiped after two days
--   app_feedback_deliveries  one row per admin: the cron sends until sent_at is set
CREATE TABLE IF NOT EXISTS app_feedback (
  feedback_id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_key TEXT NOT NULL UNIQUE,
  telegram_user_id INTEGER,
  login TEXT NOT NULL DEFAULT 'guest' CHECK (login IN ('ok', 'guest', 'failed')),
  contact TEXT,
  client_hash TEXT,
  topic TEXT NOT NULL CHECK (topic IN ('bug', 'problem', 'wish', 'advice')),
  text TEXT NOT NULL,
  screen TEXT,
  phone TEXT,
  app_version TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'done')),
  done_by INTEGER,
  done_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((login = 'ok') = (telegram_user_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_app_feedback_created ON app_feedback(created_at);
CREATE INDEX IF NOT EXISTS idx_app_feedback_user ON app_feedback(telegram_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_app_feedback_client ON app_feedback(client_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_app_feedback_status ON app_feedback(status, feedback_id);

CREATE TABLE IF NOT EXISTS app_feedback_deliveries (
  feedback_id INTEGER NOT NULL,
  admin_id INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  next_try_at TEXT NOT NULL,
  sent_at TEXT,
  PRIMARY KEY (feedback_id, admin_id)
);
CREATE INDEX IF NOT EXISTS idx_app_feedback_deliveries_wait ON app_feedback_deliveries(admin_id, sent_at, next_try_at);

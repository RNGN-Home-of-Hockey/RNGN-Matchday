-- «Профиль комментатора и личные вопросы» (the owner, 2026-12-26).
--   host_settings      the public number of a commentator (random: the number of the Telegram account never leaves the server), does he
--                      take questions, can the bot write to him (0 after he stopped the bot, 1 again with his next message)
--   host_talks         a question to one commentator and his answer. Private: only the two see it. It is public only while BOTH
--                      agree and an admin has published it; the CHECK at the end keeps that promise in the base itself
--   host_talk_blocks   host_id > 0: this fan cannot write to this commentator (a complaint); host_id = 0: to nobody (an admin)
CREATE TABLE IF NOT EXISTS host_settings (
  telegram_user_id INTEGER PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  accepts INTEGER NOT NULL DEFAULT 1 CHECK (accepts IN (0, 1)),
  reachable INTEGER NOT NULL DEFAULT 1 CHECK (reachable IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS host_talks (
  talk_id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_id INTEGER NOT NULL,
  author_id INTEGER NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'answered', 'skipped', 'reported')),
  host_message_id INTEGER,           -- the message of the bot the commentator answers to
  host_consent TEXT NOT NULL DEFAULT 'none' CHECK (host_consent IN ('none', 'yes', 'no')),
  author_consent TEXT NOT NULL DEFAULT 'none' CHECK (author_consent IN ('none', 'name', 'anon', 'no')),
  author_name TEXT,                  -- the first name as it was when the author agreed to show it
  decision TEXT NOT NULL DEFAULT 'none' CHECK (decision IN ('none', 'published', 'declined', 'hidden')),
  decided_by INTEGER,
  offered INTEGER NOT NULL DEFAULT 0, -- the admins have been asked about the present pair of consents
  offers INTEGER NOT NULL DEFAULT 0,  -- how many times they have been asked at all
  admin_messages TEXT,                -- [[chat, message], …]: what the admins got; wiped when a consent is taken back
  published_at TEXT,
  answered_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (decision <> 'published' OR (status = 'answered' AND answer IS NOT NULL AND host_consent = 'yes' AND author_consent IN ('name', 'anon')))
);
CREATE INDEX IF NOT EXISTS idx_host_talks_host ON host_talks(host_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_host_talks_author ON host_talks(author_id, created_at);
CREATE INDEX IF NOT EXISTS idx_host_talks_public ON host_talks(decision, published_at);

CREATE TABLE IF NOT EXISTS host_talk_blocks (
  host_id INTEGER NOT NULL,
  author_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (host_id, author_id)
);

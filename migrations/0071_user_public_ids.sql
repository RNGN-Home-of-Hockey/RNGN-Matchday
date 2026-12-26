-- The public number of a person in the addresses of the photos (2026-12-26): random, so the number of the Telegram account never leaves
-- the server. Given at the first showing of a photo (telegram-center-tg-photos.js). The commentators have one more, for the profile
-- (host_settings, migration 0070): the two are not the same on purpose, a circle without a name must not lead to a profile.
CREATE TABLE IF NOT EXISTS user_public_ids (
  telegram_user_id INTEGER PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

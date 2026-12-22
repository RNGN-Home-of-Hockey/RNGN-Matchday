-- The Telegram photo of a fan, for the little circles of the voters (the owner, 2026-12-22: «да» to keeping the photo from Telegram).
-- Filled by cloudflare-worker/src/telegram-center-tg-photos.js when a signed-in fan opens the app: the smallest size of the current
-- profile photo (about 160×160, a few KB), copied here so the link never expires. A row with version NULL = Telegram shows no photo
-- to the bot (none, or hidden by the privacy settings) → the initials. The photo uploaded in the profile (app_user_profiles) wins.
CREATE TABLE IF NOT EXISTS app_user_tg_photos (
  telegram_user_id INTEGER PRIMARY KEY,
  version TEXT,                -- 'tg:<file_unique_id>' (Bot API) or 'url:<hash>' (photo_url of the Mini App); NULL = no photo
  photo_mime TEXT,
  photo_base64 TEXT,
  photo_bytes INTEGER,
  checked_at TEXT NOT NULL,    -- when Telegram was last asked (ISO)
  changed_at TEXT,             -- when the kept photo last changed (ISO)
  last_auth_date INTEGER       -- auth_date of the initData of that check: a newer one = a new launch of the app
);

-- «Анкета комментатора» (the owner, 2026-12-21: «чтобы они зашли и заполнили свои профайлы, что именно они комментаторы»).
-- One link for all the commentators; the person is known by the Telegram account.
--   host_profiles  the form of a commentator. status: approved = is in app_hosts (the registry), pending = is not there yet and waits for
--                  an admin, declined = an admin said no. The photo, the city and the favourite team are in app_user_profiles, as for
--                  every person of the app; here is only what a fan does not have. phone is optional and only for the admins.
CREATE TABLE IF NOT EXISTS host_profiles (
  telegram_user_id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  about TEXT,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  consent_at TEXT NOT NULL,          -- when the person agreed to the storage of the data of the form
  decided_by INTEGER,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (telegram_user_id) REFERENCES telegram_users(telegram_user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_host_profiles_status ON host_profiles(status, created_at);

-- «Админка» for the SMM (the owner, 2026-12-26: «Ване нашему СММ дать админку… заводить опросы недели, забирать статистику… видеть все сетки»).
--   app_smm          the Telegram accounts with the SMM role: the question of the week, the numbers and the brackets in the app. They are
--                    not in app_admins on purpose: results, names, admins and the phones of the commentators stay with the admins only
--   app_smm_invites  added by @nick before that person opened the bot: gets the role after writing /admin to the bot
CREATE TABLE IF NOT EXISTS app_smm (
  telegram_user_id INTEGER PRIMARY KEY,
  added_by INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_smm_invites (
  username TEXT PRIMARY KEY,
  invited_by INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

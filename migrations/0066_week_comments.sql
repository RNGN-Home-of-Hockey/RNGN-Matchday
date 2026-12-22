-- «Вопрос недели» с комментариями (the owner, 2026-12-22: «Забьёт ли Овечкин 10 голов до конца сезона? Да / Нет… открыты и
-- голосование, и комментарии»; its place is «Трибуна», at the very top).
--   week_comments   a short text of a signed-in fan under the question; an admin hides one by its number in the bot (/week_del 12)
--   the first question is asked here, unless an admin has already opened one with /week
CREATE TABLE IF NOT EXISTS week_comments (
  comment_id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL,
  telegram_user_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'shown' CHECK (status IN ('shown', 'hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (question_id) REFERENCES week_questions(question_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_week_comments_question ON week_comments(question_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_week_comments_user ON week_comments(telegram_user_id, created_at);

INSERT INTO week_questions(text, kind, options_json, status)
SELECT 'Забьёт ли Овечкин 10 голов до конца сезона?', 'options', '["Да","Нет"]', 'open'
WHERE NOT EXISTS (SELECT 1 FROM week_questions WHERE status = 'open')
  AND NOT EXISTS (SELECT 1 FROM week_questions WHERE text = 'Забьёт ли Овечкин 10 голов до конца сезона?');

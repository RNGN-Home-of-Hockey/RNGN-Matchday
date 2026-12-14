-- «Огонёк» под голом (the owner, 2026-12-14: «под каждым голом зритель может оставлять огонёк — топовый гол… Один зритель — один
-- такой голос. Будем выбирать лучшие голы недели… у каждого гола подсвечивается, сколько поставили голосов»).
--   goal_votes        one 🔥 per fan per goal (a second tap takes it back); a goal is the NHL game id + the event id of the goal
--   goal_vote_goals   the goal as it was when it got its first 🔥 (read from the NHL by the server, never from the app) and the number
--                     of 🔥 it has, so the best goals of the week are one indexed query; first_vote_at puts the goal in its week
CREATE TABLE IF NOT EXISTS goal_votes (
  game_pk INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  telegram_user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (game_pk, event_id, telegram_user_id),
  FOREIGN KEY (telegram_user_id) REFERENCES telegram_users(telegram_user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_goal_votes_user ON goal_votes(telegram_user_id, game_pk);

CREATE TABLE IF NOT EXISTS goal_vote_goals (
  game_pk INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  votes INTEGER NOT NULL DEFAULT 0,
  scorer_id INTEGER,
  scorer_ru TEXT,
  scorer_en TEXT,
  team TEXT,
  away_tri TEXT,
  home_tri TEXT,
  away_score INTEGER,
  home_score INTEGER,
  period TEXT,
  time TEXT,
  clip_url TEXT,
  poster_url TEXT,
  first_vote_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (game_pk, event_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_vote_goals_week ON goal_vote_goals(first_vote_at, votes);

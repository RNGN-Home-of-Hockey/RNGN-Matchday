-- The goals of МЧМ (the owner, 2026-12-27: «на странице МЧМ, как на главной, голы за вчерашний игровой день, все»).
--   tournament_goals       every goal of a finished game as Wikipedia has it, only when the list of the game is complete; n = its number
--                          in the game (1, 2, …), so a corrected time keeps the 🔥 of the goal
--   tournament_goal_votes  one 🔥 per fan per goal, apart from goal_votes: the best goals of the week in the NHL do not see them
CREATE TABLE IF NOT EXISTS tournament_goals (
  tournament TEXT NOT NULL,
  game_no INTEGER NOT NULL,
  n INTEGER NOT NULL,
  team TEXT NOT NULL,
  second INTEGER NOT NULL,                  -- from the start of the game
  scorer TEXT NOT NULL,
  assists_json TEXT NOT NULL DEFAULT '[]',
  tag TEXT,                                 -- PP, SH, EN, PS
  home_score INTEGER NOT NULL,              -- the score after the goal, the sides follow the schedule
  away_score INTEGER NOT NULL,
  PRIMARY KEY (tournament, game_no, n)
);

CREATE TABLE IF NOT EXISTS tournament_goal_votes (
  tournament TEXT NOT NULL,
  game_no INTEGER NOT NULL,
  n INTEGER NOT NULL,
  telegram_user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tournament, game_no, n, telegram_user_id),
  FOREIGN KEY (telegram_user_id) REFERENCES telegram_users(telegram_user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tournament_goal_votes_user ON tournament_goal_votes(telegram_user_id, tournament);

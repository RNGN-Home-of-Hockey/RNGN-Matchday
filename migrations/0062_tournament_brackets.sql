-- «Сетка МЧМ-2027» (the owner, 2026-12-18: «заполните сетку этого турнира прямо в нашем приложении… как заполнил каждый комментатор…
-- приходите, соревнуйтесь с нами»). One bracket per person and tournament; the tournament is a key, so the next one needs no new table.
--   tournament_brackets  the bracket of a fan or a commentator (app_hosts); score is counted again from the results every time they change
--   tournament_results   the finished games; source: wiki = read by the schedule, admin = typed in the bot (never overwritten by wiki),
--                        test = invented results of the test copy (BRACKET_TEST_MODE), never on the live one
CREATE TABLE IF NOT EXISTS tournament_brackets (
  tournament TEXT NOT NULL,
  telegram_user_id INTEGER NOT NULL,
  public_id TEXT NOT NULL UNIQUE,          -- random: the address of the bracket for the others, never the Telegram id
  bracket_json TEXT NOT NULL,
  champion TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   -- the last change by the person (the earlier one is higher on equal points)
  PRIMARY KEY (tournament, telegram_user_id),
  FOREIGN KEY (telegram_user_id) REFERENCES telegram_users(telegram_user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tournament_brackets_board ON tournament_brackets(tournament, score DESC, updated_at);
CREATE INDEX IF NOT EXISTS idx_tournament_brackets_user ON tournament_brackets(telegram_user_id);

CREATE TABLE IF NOT EXISTS tournament_results (
  tournament TEXT NOT NULL,
  game_no INTEGER NOT NULL,
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  home_score INTEGER NOT NULL,
  away_score INTEGER NOT NULL,
  ending TEXT NOT NULL DEFAULT 'REG' CHECK (ending IN ('REG', 'OT', 'SO')),
  source TEXT NOT NULL CHECK (source IN ('wiki', 'admin', 'test')),
  entered_by INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tournament, game_no)
);

-- The score of every single game, apart from the bracket: may be changed until the game starts.
-- The teams are kept with the guess: if the pair of a play-off game turns out to be another one, the guess gives nothing.
CREATE TABLE IF NOT EXISTS tournament_picks (
  tournament TEXT NOT NULL,
  telegram_user_id INTEGER NOT NULL,
  game_no INTEGER NOT NULL,
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  home_score INTEGER NOT NULL,
  away_score INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tournament, telegram_user_id, game_no)
);

-- The pairs of the play-off games, known some hours before them (Wikipedia or an admin).
CREATE TABLE IF NOT EXISTS tournament_pairs (
  tournament TEXT NOT NULL,
  game_no INTEGER NOT NULL,
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('wiki','admin')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tournament, game_no)
);

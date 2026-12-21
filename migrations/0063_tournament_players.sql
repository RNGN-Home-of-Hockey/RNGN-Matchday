-- The teams and the players of a tournament of national teams (the owner, 2026-12-21: the base of the players of МЧМ-2027 for the fans and
-- the commentators). The tournament is a key, so the next one needs no new table. Codes of the teams are the ones of the bracket (v44).
-- NULL everywhere = the source does not have it; the app shows a dash and never a guess.
CREATE TABLE IF NOT EXISTS tournament_teams (
  tournament TEXT NOT NULL,
  code TEXT NOT NULL,                       -- SWE, FIN, SUI, ...
  name_ru TEXT NOT NULL,
  group_code TEXT,
  roster_status TEXT NOT NULL CHECK (roster_status IN ('preliminary', 'final')),
  roster_note_ru TEXT,                      -- what is still open: «Окончательный состав обещан 23 декабря»
  announced_on TEXT,                        -- the day the federation named this roster
  checked_on TEXT NOT NULL,                 -- the day we last compared it with the source
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  head_coach TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (tournament, code)
);

CREATE TABLE IF NOT EXISTS tournament_players (
  tournament TEXT NOT NULL,
  player_id TEXT NOT NULL,                  -- swe-axel-elofsson: stays the same when the data is loaded again
  team TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ru TEXT NOT NULL,
  name_ru_source TEXT NOT NULL CHECK (name_ru_source IN ('sportsru', 'transcription')),
  number INTEGER,
  position TEXT NOT NULL CHECK (position IN ('G', 'D', 'F')),
  position_detail TEXT,                     -- C, L, R
  birth_date TEXT,
  birth_city TEXT,
  birth_country TEXT,
  height_cm INTEGER,
  weight_kg INTEGER,
  shoots TEXT,
  club TEXT,
  league TEXT,
  nhl_id INTEGER,
  nhl_rights TEXT,                          -- the club that holds the rights now; after a trade it is not the one of the draft
  draft_year INTEGER,
  draft_round INTEGER,
  draft_overall INTEGER,
  draft_team TEXT,
  draft_eligible INTEGER,
  season_id TEXT,
  season_json TEXT NOT NULL DEFAULT '[]',   -- [{league, team, gp, g, a, p, pim, plus_minus, gaa, sv_pct}]
  stats_source_url TEXT,
  stats_as_of TEXT,
  audio_url TEXT,
  pronunciation_text TEXT,
  pronunciation_source_url TEXT,
  summary_ru TEXT,
  summary_source_name TEXT,
  summary_source_url TEXT,
  sources_json TEXT NOT NULL DEFAULT '[]',  -- [{fields, name, url}]
  updated_at TEXT NOT NULL,
  PRIMARY KEY (tournament, player_id)
);

CREATE INDEX IF NOT EXISTS idx_tournament_players_team ON tournament_players(tournament, team);

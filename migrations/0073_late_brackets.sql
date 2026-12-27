-- a bracket of the tournament may be filled in after the start (the owner, 2026-12-27: «сетку можно заполнять в любой день»)
--   scored   NULL = every part gives points: saved before the start, as all the rows that exist now
--            a JSON list = only these parts do; the stages that had started when it was saved give nothing
ALTER TABLE tournament_brackets ADD COLUMN scored TEXT;

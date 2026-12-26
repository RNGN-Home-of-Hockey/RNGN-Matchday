-- The slides about what the app can do (v50, the owner, 2026-12-26), shown once to everybody. Kept apart from onboarded_at (the
-- questions about the favourite team): who answered those long ago has not seen the slides yet.
ALTER TABLE fan_profiles ADD COLUMN welcome_at TEXT;  -- when the slides were first shown; NULL = not yet

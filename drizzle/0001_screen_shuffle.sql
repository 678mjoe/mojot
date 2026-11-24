-- Incremental migration for existing databases adding per-pass screening shuffle state.
-- Fresh installs running 0000_init.sql already include these columns.

ALTER TABLE user_deck_state ADD COLUMN screen_round INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_deck_state ADD COLUMN screen_seed INTEGER NOT NULL DEFAULT 0;

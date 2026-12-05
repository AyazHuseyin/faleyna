ALTER TABLE app.kind ADD COLUMN min_client integer NOT NULL DEFAULT 1 CHECK (min_client > 0);
ALTER TABLE app.offering ADD COLUMN daily_free_slots integer NOT NULL DEFAULT 0 CHECK (daily_free_slots >= 0);

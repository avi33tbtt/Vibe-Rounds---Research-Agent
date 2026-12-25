-- The autonomous run (PLAN §9.1): what it did and what the user asked of it. Append-only.
CREATE TABLE auto_event (
  id bigserial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  kind text NOT NULL CHECK (kind IN
    ('started','stage','waiting','pause','stop','takeover','paused','stopped','handed_over','failed','finished')),
  detail jsonb,
  user_id int NOT NULL REFERENCES app_user(id),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER auto_event_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON auto_event
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

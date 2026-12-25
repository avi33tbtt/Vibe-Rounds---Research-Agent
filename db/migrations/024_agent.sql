-- What agents did for a study, in order. Model text is stored as produced (PLAN §13).
CREATE TABLE agent_log (
  id bigserial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  turn uuid NOT NULL,
  role text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('started','tool','refused','finished','stopped')),
  detail jsonb NOT NULL,
  user_id int NOT NULL REFERENCES app_user(id),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_log_study ON agent_log (study_id, id);
CREATE TRIGGER agent_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON agent_log
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- Settings an admin changes in the app. The model key is stored encrypted; the secret that opens it is
-- in the server's environment, not here.
CREATE TABLE app_setting (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One row per model call, written before the call, so a failed call still counts against the budget.
CREATE TABLE model_call (
  id bigserial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  role text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  prompt_hash text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX model_call_study ON model_call (study_id);
CREATE TRIGGER model_call_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON model_call
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

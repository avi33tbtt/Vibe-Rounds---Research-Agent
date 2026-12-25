-- How a study moves on (PLAN §9.1). Every change of mode, suggestion and answer records who did it.
ALTER TABLE study ADD COLUMN mode text NOT NULL DEFAULT 'human' CHECK (mode IN ('human','auto'));
CREATE TABLE suggestion (
  id serial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  turn uuid NOT NULL,
  base_version int NOT NULL,
  fields jsonb NOT NULL,
  requested_by int NOT NULL REFERENCES app_user(id),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE suggestion_answer (
  suggestion_id int PRIMARY KEY REFERENCES suggestion(id),
  outcome text NOT NULL CHECK (outcome IN ('accepted','edited','rejected')),
  version_id int REFERENCES protocol_version(id),
  user_id int NOT NULL REFERENCES app_user(id),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER suggestion_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON suggestion
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER suggestion_answer_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON suggestion_answer
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

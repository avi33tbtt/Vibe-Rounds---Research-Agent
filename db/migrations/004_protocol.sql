CREATE TABLE protocol_version (
  id serial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  version int NOT NULL,
  content jsonb NOT NULL,
  hash text NOT NULL,
  reason text,
  created_by int NOT NULL REFERENCES app_user(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (study_id, version),
  CHECK (version = 1 OR length(trim(coalesce(reason, ''))) > 0)
);
CREATE TRIGGER protocol_version_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON protocol_version
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

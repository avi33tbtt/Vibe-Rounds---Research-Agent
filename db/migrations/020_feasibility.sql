-- A feasibility assessment (PLAN §3, §8): which protocol version on which data, and what was found. Counts only.
CREATE TABLE feasibility (
  id serial PRIMARY KEY,
  version_id int NOT NULL REFERENCES protocol_version(id),
  snapshot_hash text NOT NULL,
  result jsonb NOT NULL,
  created_by int NOT NULL REFERENCES app_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER feasibility_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON feasibility
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

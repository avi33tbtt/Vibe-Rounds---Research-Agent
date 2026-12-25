-- An investigation plan (PLAN §3): the step graph compiled from an approved protocol version on one data snapshot.
CREATE TABLE investigation_plan (
  id serial PRIMARY KEY,
  version_id int NOT NULL REFERENCES protocol_version(id),
  dataset_id int NOT NULL REFERENCES dataset(id),
  snapshot_hash text NOT NULL,
  steps jsonb NOT NULL,
  hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, dataset_id, hash)
);
CREATE TRIGGER investigation_plan_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON investigation_plan
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
-- R4: only an approved version is compiled.
CREATE FUNCTION check_plan() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM approval WHERE version_id = NEW.version_id) THEN
    RAISE EXCEPTION 'only an approved version can be compiled';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER investigation_plan_approved BEFORE INSERT ON investigation_plan
  FOR EACH ROW EXECUTE FUNCTION check_plan();

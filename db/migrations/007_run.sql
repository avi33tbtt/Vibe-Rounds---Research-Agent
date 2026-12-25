-- Execution history. Nothing is updated: a run's status is its latest run-level step.
CREATE TABLE run (
  id serial PRIMARY KEY,
  version_id int NOT NULL REFERENCES protocol_version(id),
  started_by int NOT NULL REFERENCES app_user(id),
  started_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE step (
  id bigserial PRIMARY KEY,
  run_id int NOT NULL REFERENCES run(id),
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('started','succeeded','failed','retried','cancelled')),
  detail jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE decision (
  id bigserial PRIMARY KEY,
  run_id int NOT NULL REFERENCES run(id),
  actor_kind text NOT NULL CHECK (actor_kind IN ('user','agent')),
  actor text NOT NULL,
  text text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE deviation (
  id bigserial PRIMARY KEY,
  run_id int NOT NULL REFERENCES run(id),
  reason text NOT NULL CHECK (length(trim(reason)) > 0),
  new_version_id int REFERENCES protocol_version(id),
  at timestamptz NOT NULL DEFAULT now()
);

-- R4 again, at the point of execution.
CREATE FUNCTION check_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM protocol_version v JOIN approval a ON a.version_id = v.id
                 JOIN study s ON s.id = v.study_id
                 WHERE v.id = NEW.version_id AND v.id = latest_version(s.id) AND s.state IN ('approved','running')) THEN
    RAISE EXCEPTION 'cannot run: version is not the approved latest version';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER run_check BEFORE INSERT ON run FOR EACH ROW EXECUTE FUNCTION check_run();

CREATE TRIGGER run_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON run
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER step_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON step
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER decision_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON decision
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER deviation_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON deviation
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

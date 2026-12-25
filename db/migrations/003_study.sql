CREATE TABLE project (
  id serial PRIMARY KEY,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  created_by int NOT NULL REFERENCES app_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE study (
  id serial PRIMARY KEY,
  project_id int NOT NULL REFERENCES project(id),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  state text NOT NULL DEFAULT 'draft',
  created_by int NOT NULL REFERENCES app_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- The state machine (PLAN §3). The database refuses any move not listed here.
CREATE TABLE study_transition (from_state text NOT NULL, to_state text NOT NULL, PRIMARY KEY (from_state, to_state));
INSERT INTO study_transition VALUES
  ('draft','knowledge'), ('knowledge','designed'), ('designed','feasibility'),
  ('feasibility','protocol-ready'), ('protocol-ready','approved'), ('approved','running'),
  ('running','evaluating'), ('evaluating','complete'),
  -- going back to revise; a changed protocol needs approval again (R5)
  ('feasibility','designed'), ('protocol-ready','designed'),
  ('approved','protocol-ready'), ('running','protocol-ready'), ('evaluating','protocol-ready'),
  ('feasibility','rejected'), ('protocol-ready','rejected'),
  ('running','failed'), ('evaluating','failed');
INSERT INTO study_transition
  SELECT s, 'cancelled' FROM unnest(ARRAY['draft','knowledge','designed','feasibility',
    'protocol-ready','approved','running','evaluating']) s;

CREATE FUNCTION check_study_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'draft' THEN RAISE EXCEPTION 'a study starts in draft'; END IF;
  ELSIF NEW.state <> OLD.state AND NOT EXISTS
      (SELECT 1 FROM study_transition WHERE from_state = OLD.state AND to_state = NEW.state) THEN
    RAISE EXCEPTION 'illegal transition % -> %', OLD.state, NEW.state;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER study_state BEFORE INSERT OR UPDATE ON study
  FOR EACH ROW EXECUTE FUNCTION check_study_state();

CREATE TABLE study_event (
  id bigserial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  from_state text NOT NULL,
  to_state text NOT NULL,
  user_id int NOT NULL REFERENCES app_user(id),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER study_event_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON study_event
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

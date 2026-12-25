CREATE TABLE approval (
  version_id int PRIMARY KEY REFERENCES protocol_version(id),
  hash text NOT NULL,
  approved_by int NOT NULL REFERENCES app_user(id),
  approved_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER approval_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON approval
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE FUNCTION latest_version(sid int) RETURNS int LANGUAGE sql STABLE AS
  $$ SELECT id FROM protocol_version WHERE study_id = sid ORDER BY version DESC LIMIT 1 $$;

CREATE FUNCTION check_approval() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v protocol_version;
BEGIN
  SELECT * INTO v FROM protocol_version WHERE id = NEW.version_id;
  IF v.hash <> NEW.hash THEN RAISE EXCEPTION 'approval hash does not match the version'; END IF;
  IF v.id <> latest_version(v.study_id) THEN RAISE EXCEPTION 'only the latest version can be approved'; END IF;
  IF NOT EXISTS (SELECT 1 FROM app_user WHERE id = NEW.approved_by AND role IN ('admin','reviewer') AND NOT disabled)
    THEN RAISE EXCEPTION 'this user cannot approve'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER approval_check BEFORE INSERT ON approval FOR EACH ROW EXECUTE FUNCTION check_approval();

-- R4: no study is approved or running unless its latest protocol version is approved.
CREATE FUNCTION check_study_approved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('approved','running') AND NOT EXISTS
      (SELECT 1 FROM approval WHERE version_id = latest_version(NEW.id)) THEN
    RAISE EXCEPTION 'latest protocol version is not approved';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER study_state_approved BEFORE UPDATE ON study FOR EACH ROW EXECUTE FUNCTION check_study_approved();

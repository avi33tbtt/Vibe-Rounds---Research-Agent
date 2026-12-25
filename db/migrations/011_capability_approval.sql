CREATE TABLE capability_decision (
  id bigserial PRIMARY KEY,
  capability_pk int NOT NULL REFERENCES capability(id),
  decision text NOT NULL CHECK (decision IN ('approve','revoke')),
  user_id int NOT NULL REFERENCES app_user(id),
  scope jsonb,
  reason text,
  at timestamptz NOT NULL DEFAULT now(),
  CHECK (decision = 'approve' OR length(trim(coalesce(reason, ''))) > 0),
  CHECK (decision = 'revoke' OR scope IS NOT NULL)
);
CREATE TRIGGER capability_decision_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON capability_decision
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE FUNCTION check_admin_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_user WHERE id = NEW.user_id AND role = 'admin' AND NOT disabled) THEN
    RAISE EXCEPTION 'only an admin can approve or revoke';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capability_decision_admin BEFORE INSERT ON capability_decision
  FOR EACH ROW EXECUTE FUNCTION check_admin_decision();

-- R1: nothing becomes approved or executable without an admin's approval.
CREATE FUNCTION check_capability_permitted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('approved','executable') AND NEW.status <> OLD.status AND coalesce(
      (SELECT decision FROM capability_decision WHERE capability_pk = NEW.id ORDER BY id DESC LIMIT 1), '') <> 'approve' THEN
    RAISE EXCEPTION 'not approved by an admin';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capability_state_permitted BEFORE UPDATE ON capability
  FOR EACH ROW EXECUTE FUNCTION check_capability_permitted();

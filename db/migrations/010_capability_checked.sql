CREATE FUNCTION check_capability_checked() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'checked' AND OLD.status <> 'checked' AND NOT (gate_passed(NEW.id, 'integrity')
      AND gate_passed(NEW.id, 'compatibility') AND gate_passed(NEW.id, 'validation')) THEN
    RAISE EXCEPTION 'gates have not all passed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capability_state_checked BEFORE UPDATE ON capability
  FOR EACH ROW EXECUTE FUNCTION check_capability_checked();

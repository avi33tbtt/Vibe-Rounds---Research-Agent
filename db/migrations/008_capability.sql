CREATE TABLE capability (
  id serial PRIMARY KEY,
  capability_id text NOT NULL,
  version text NOT NULL,
  sha256 text NOT NULL,
  manifest jsonb NOT NULL,
  status text NOT NULL DEFAULT 'discovered',
  indexed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (capability_id, version, sha256)
);
CREATE TABLE capability_transition (from_status text, to_status text, PRIMARY KEY (from_status, to_status));
INSERT INTO capability_transition VALUES
  ('discovered','checked'), ('checked','approved'), ('approved','executable'),
  ('discovered','rejected'), ('checked','rejected'),
  ('approved','revoked'), ('executable','revoked');

-- A manifest never changes; a new version or checksum is a new row, starting at discovered.
CREATE FUNCTION check_capability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'discovered' THEN RAISE EXCEPTION 'a capability starts as discovered'; END IF;
  ELSIF (NEW.capability_id, NEW.version, NEW.sha256, NEW.manifest)
        IS DISTINCT FROM (OLD.capability_id, OLD.version, OLD.sha256, OLD.manifest) THEN
    RAISE EXCEPTION 'a manifest cannot be changed';
  ELSIF NEW.status <> OLD.status AND NOT EXISTS (SELECT 1 FROM capability_transition
        WHERE from_status = OLD.status AND to_status = NEW.status) THEN
    RAISE EXCEPTION 'illegal capability status % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER capability_state BEFORE INSERT OR UPDATE ON capability
  FOR EACH ROW EXECUTE FUNCTION check_capability();
CREATE TRIGGER capability_no_delete BEFORE DELETE OR TRUNCATE ON capability
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

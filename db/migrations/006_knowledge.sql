CREATE TABLE reference (
  id serial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  pmid text CHECK (pmid ~ '^[0-9]+$'),
  doi text CHECK (doi ~ '^10\.'),
  title text NOT NULL,
  query text NOT NULL,
  retrieved_on date NOT NULL,
  CHECK (pmid IS NOT NULL OR doi IS NOT NULL)
);
CREATE TABLE hypothesis (
  id serial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  text text NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','selected','tested','set-aside')),
  created_by int NOT NULL REFERENCES app_user(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE claim (
  id serial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  label text NOT NULL CHECK (label IN ('published_evidence','hypothesis','dataset_finding')),
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE claim_source (
  claim_id int NOT NULL REFERENCES claim(id),
  reference_id int NOT NULL REFERENCES reference(id),
  passage text NOT NULL CHECK (length(trim(passage)) > 0),
  PRIMARY KEY (claim_id, reference_id)
);
CREATE TRIGGER reference_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON reference
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER claim_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON claim
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER claim_source_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON claim_source
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE FUNCTION check_claim_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'claim_source' THEN
    IF NOT EXISTS (SELECT 1 FROM claim c JOIN reference r ON r.study_id = c.study_id
                   WHERE c.id = NEW.claim_id AND r.id = NEW.reference_id) THEN
      RAISE EXCEPTION 'claim and reference belong to different studies';
    END IF;
  ELSIF NEW.label = 'published_evidence' AND NOT EXISTS (SELECT 1 FROM claim_source WHERE claim_id = NEW.id) THEN
    RAISE EXCEPTION 'a published claim needs a source';
  END IF;
  RETURN NEW;
END $$;
-- Deferred to commit, so a claim and its sources can be written in one transaction.
CREATE CONSTRAINT TRIGGER claim_needs_source AFTER INSERT ON claim
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_claim_source();
CREATE TRIGGER claim_source_same_study BEFORE INSERT ON claim_source
  FOR EACH ROW EXECUTE FUNCTION check_claim_source();

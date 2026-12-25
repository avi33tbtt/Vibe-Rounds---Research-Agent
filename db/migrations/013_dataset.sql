-- Imported FHIR data (synthetic only, R9). A dataset is never edited; it can be deleted whole.
CREATE TABLE dataset (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  snapshot_hash text NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE fhir_resource (
  dataset_id int NOT NULL REFERENCES dataset(id) ON DELETE CASCADE,
  resource_type text NOT NULL,
  resource_id text NOT NULL,
  patient_id text NOT NULL,
  body jsonb NOT NULL,
  PRIMARY KEY (dataset_id, resource_type, resource_id)
);
CREATE INDEX fhir_resource_patient ON fhir_resource (dataset_id, patient_id);
CREATE TRIGGER dataset_no_update BEFORE UPDATE ON dataset FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER fhir_resource_no_update BEFORE UPDATE ON fhir_resource FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

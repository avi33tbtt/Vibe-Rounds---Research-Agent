-- The machine-readable cohort an agent proposed for a candidate. Numbers in it come from a model, not from a
-- named source, so they are listed as demo values (R10).
CREATE TABLE candidate_cohort (
  id serial PRIMARY KEY,
  candidate_id int NOT NULL REFERENCES candidate(id),
  definition jsonb NOT NULL,
  demo_values jsonb NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER candidate_cohort_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON candidate_cohort
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

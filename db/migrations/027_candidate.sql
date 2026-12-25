-- Study designs an agent proposed. Nothing here runs: a candidate becomes a protocol version a user approves.
CREATE TABLE candidate (
  id serial PRIMARY KEY,
  study_id int NOT NULL REFERENCES study(id),
  design text NOT NULL CHECK (design IN ('retrospective_cohort','case_control','cross_sectional','prospective_cohort','interventional')),
  -- R7: the engine executes retrospective cohorts only. The database sets this, not the model.
  executable boolean GENERATED ALWAYS AS (design = 'retrospective_cohort') STORED,
  content jsonb NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER candidate_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON candidate
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

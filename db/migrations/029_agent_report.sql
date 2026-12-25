-- What the statistical, evidence and discovery agents wrote about one finished run.
CREATE TABLE agent_report (
  id serial PRIMARY KEY,
  run_id int NOT NULL REFERENCES run(id),
  kind text NOT NULL CHECK (kind IN ('statistics','evidence','discovery')),
  content jsonb NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER agent_report_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON agent_report
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

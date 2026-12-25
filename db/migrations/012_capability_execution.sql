CREATE TABLE capability_execution (
  id bigserial PRIMARY KEY,
  capability_pk int NOT NULL REFERENCES capability(id),
  user_id int NOT NULL REFERENCES app_user(id),
  status text NOT NULL CHECK (status IN ('ok','failed')),
  provenance jsonb NOT NULL,
  error text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER capability_execution_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON capability_execution
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

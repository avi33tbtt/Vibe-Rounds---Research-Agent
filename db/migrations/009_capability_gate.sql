CREATE TABLE capability_gate (
  id bigserial PRIMARY KEY,
  capability_pk int NOT NULL REFERENCES capability(id),
  gate text NOT NULL CHECK (gate IN ('integrity','compatibility','validation')),
  passed boolean NOT NULL,
  detail text NOT NULL DEFAULT '',
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER capability_gate_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON capability_gate
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- The latest result of one gate (false if never run).
CREATE FUNCTION gate_passed(pk int, g text) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT coalesce((SELECT passed FROM capability_gate WHERE capability_pk = pk AND gate = g
                      ORDER BY id DESC LIMIT 1), false) $$;

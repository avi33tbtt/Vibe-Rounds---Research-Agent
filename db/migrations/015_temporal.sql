-- Layer 2 (PLAN §4): named temporal contexts. Versions are append-only.
CREATE TABLE temporal_context (
  id serial PRIMARY KEY,
  context_id text NOT NULL CHECK (context_id ~ '^[a-z][a-z0-9_]{1,63}$'),
  version int NOT NULL CHECK (version > 0),
  kind text NOT NULL CHECK (kind IN ('window','sequence','interval')),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  definition jsonb NOT NULL,
  source text NOT NULL CHECK (length(trim(source)) > 0),
  UNIQUE (context_id, version)
);
CREATE TRIGGER temporal_context_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON temporal_context
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- Layer 3 (PLAN §4): forms, definitions and rules read from the Marketplace. Append-only; drafts stay drafts.
CREATE TABLE context_item (
  id serial PRIMARY KEY,
  item_id text NOT NULL CHECK (item_id <> ''),
  version text NOT NULL CHECK (version <> ''),
  kind text NOT NULL CHECK (kind IN ('form','rules','definition')),
  title text NOT NULL,
  status text NOT NULL,
  path text NOT NULL,
  sha256 text NOT NULL,
  body jsonb NOT NULL,
  codes jsonb NOT NULL,
  UNIQUE (item_id, version)
);
CREATE TRIGGER context_item_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON context_item
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

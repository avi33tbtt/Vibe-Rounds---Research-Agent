-- Every verified Marketplace item (PLAN §19). Items are data and append-only; the latest sync says which are current.
CREATE TABLE content_item (
  id serial PRIMARY KEY,
  list text NOT NULL CHECK (list IN ('fhir','emr')),
  path text NOT NULL,
  item_id text NOT NULL CHECK (item_id <> ''),
  version text NOT NULL CHECK (version <> ''),
  role text NOT NULL,
  sha256 text NOT NULL,
  title text NOT NULL,
  status text NOT NULL,
  draft boolean NOT NULL,
  usable boolean NOT NULL,
  reason text,
  body jsonb,
  UNIQUE (list, path, sha256),
  CHECK (usable = (reason IS NULL))
);
CREATE TRIGGER content_item_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON content_item
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE TABLE content_sync (
  id serial PRIMARY KEY,
  items integer[] NOT NULL,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER content_sync_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON content_sync
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

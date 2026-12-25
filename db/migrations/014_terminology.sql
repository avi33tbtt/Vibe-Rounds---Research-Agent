-- Layer 1 (PLAN §4): clinical elements, their codes, and mappings between codes. Versions are append-only.
CREATE TABLE element (
  id serial PRIMARY KEY,
  element_id text NOT NULL CHECK (element_id ~ '^[a-z][a-z0-9_]{1,63}$'),
  version int NOT NULL CHECK (version > 0),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  resource_type text NOT NULL,
  unit text,
  source text NOT NULL CHECK (length(trim(source)) > 0),
  UNIQUE (element_id, version)
);
CREATE TABLE element_code (
  element_pk int NOT NULL REFERENCES element(id),
  system text NOT NULL CHECK (system <> ''),
  code text NOT NULL CHECK (code <> ''),
  display text,
  PRIMARY KEY (element_pk, system, code)
);
CREATE TABLE code_mapping (
  from_system text NOT NULL,
  from_code text NOT NULL,
  to_system text NOT NULL,
  to_code text NOT NULL,
  source text NOT NULL CHECK (length(trim(source)) > 0),
  PRIMARY KEY (from_system, from_code, to_system, to_code)
);
CREATE TRIGGER element_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON element
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER element_code_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON element_code
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER code_mapping_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON code_mapping
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

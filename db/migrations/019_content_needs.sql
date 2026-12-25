-- What each content item needs, and the research variables its fields give (PLAN §19). Derived from the item,
-- which never changes, so these do not either.
CREATE TABLE content_needs (
  item_pk int PRIMARY KEY REFERENCES content_item(id),
  analytics jsonb NOT NULL,
  modules jsonb NOT NULL,
  reason text
);
CREATE TABLE content_variable (
  item_pk int NOT NULL REFERENCES content_item(id),
  field text NOT NULL,
  system text,
  code text,
  unit text,
  reason text,
  CHECK ((reason IS NULL) = (system IS NOT NULL AND code IS NOT NULL))
);
CREATE INDEX content_variable_item ON content_variable (item_pk);
CREATE TRIGGER content_needs_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON content_needs
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER content_variable_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON content_variable
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

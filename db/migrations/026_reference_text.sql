-- The retrieved text a claim can point to (PLAN §14). Only an abstract is read.
ALTER TABLE reference ADD COLUMN abstract text NOT NULL DEFAULT '';
ALTER TABLE reference ADD COLUMN source text NOT NULL DEFAULT '';

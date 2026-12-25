-- Which app holds which dataset, and what was verified when it was loaded (PLAN §12).
CREATE TABLE dataset_load (
  id serial PRIMARY KEY,
  dataset_id integer NOT NULL REFERENCES dataset(id),
  app text NOT NULL,
  batch text NOT NULL,
  snapshot_hash text NOT NULL,
  counts jsonb NOT NULL,
  loaded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dataset_id, app)
);

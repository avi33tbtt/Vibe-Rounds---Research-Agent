-- R5: a run whose protocol changed waits; it does not fail.
ALTER TABLE step DROP CONSTRAINT step_status_check;
ALTER TABLE step ADD CONSTRAINT step_status_check
  CHECK (status IN ('started','succeeded','failed','retried','cancelled','paused'));

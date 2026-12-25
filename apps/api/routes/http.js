// Shared by the route files. A refusal from the core is shown to the user; anything else stays internal.
const { requireRole } = require('../auth');

class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const PG = { 23503: 'it is still referred to by other records', 23505: 'that name is already used', 23514: 'a required value is missing' };

const act = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    if (err instanceof Refused) return res.status(err.status).json({ error: err.message });
    if (PG[err.code]) return res.status(409).json({ error: PG[err.code] });
    // P0001 is RAISE EXCEPTION: the messages of this project's own database rules.
    if (err.code === 'P0001') return res.status(400).json({ error: err.message });
    // Core refusals are plain Errors; database, system and programming errors are not.
    if (err.constructor === Error && !err.code) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  }
};

const read = requireRole();
const write = requireRole('researcher', 'admin');

const idOf = (value) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Refused(400, 'bad id');
  return n;
};

const found = (row, what) => {
  if (!row) throw new Refused(404, `no such ${what}`);
  return row;
};

module.exports = { act, read, write, idOf, found, Refused };

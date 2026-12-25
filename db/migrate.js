// Applies db/migrations/*.sql in name order, once each. Safe to run repeatedly and concurrently.
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, 'migrations');

async function migrate(pool) {
  const client = await pool.connect();
  const applied = [];
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('vrr-migrate'))");
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migration (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Set((await client.query('SELECT name FROM schema_migration')).rows.map((r) => r.name));
    for (const name of fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await client.query(fs.readFileSync(path.join(DIR, name), 'utf8'));
      await client.query('INSERT INTO schema_migration (name) VALUES ($1)', [name]);
      applied.push(name);
    }
    await client.query('COMMIT');
    return applied;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { migrate };

if (require.main === module) {
  const { createPool } = require('./pool');
  const pool = createPool();
  migrate(pool)
    .then((names) => console.log(names.length ? `applied: ${names.join(', ')}` : 'up to date'))
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => pool.end());
}

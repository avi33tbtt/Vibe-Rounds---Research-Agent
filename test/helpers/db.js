// A throwaway database per test. TEST_DATABASE_URL must allow CREATE DATABASE.
const { randomBytes } = require('node:crypto');
const { createPool } = require('../../db/pool');
const { migrate } = require('../../db/migrate');

const BASE = process.env.TEST_DATABASE_URL || 'postgres://dev:dev@127.0.0.1:5432/postgres';

async function freshDb(t, { migrated = true } = {}) {
  const name = `vrr_test_${randomBytes(6).toString('hex')}`;
  const admin = createPool(BASE);
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(BASE);
  url.pathname = `/${name}`;
  const pool = createPool(url.href);
  // DROP ... FORCE can reach a connection that is still closing.
  pool.on('connect', (client) => client.on('error', () => {}));
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  });
  if (migrated) await migrate(pool);
  return pool;
}

module.exports = { freshDb };

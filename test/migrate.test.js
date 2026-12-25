const test = require('node:test');
const assert = require('node:assert');
const { migrate } = require('../db/migrate');
const { freshDb } = require('./helpers/db');

test('an empty database migrates twice safely', async (t) => {
  const pool = await freshDb(t, { migrated: false });
  const first = await migrate(pool);
  assert.ok(first.includes('001_base.sql'));
  assert.deepStrictEqual(await migrate(pool), []);
});

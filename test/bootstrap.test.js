const test = require('node:test');
const assert = require('node:assert');
const { bootstrap } = require('../apps/api/bootstrap');
const { login } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');

test('startup migrates an empty database and creates the first admin once', async (t) => {
  const pool = await freshDb(t, { migrated: false });
  const env = { ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'first-password-1' };
  assert.strictEqual((await bootstrap(pool, env)).role, 'admin');
  assert.strictEqual(await bootstrap(pool, { ...env, ADMIN_PASSWORD: 'other-password-2' }), null);
  assert.ok(await login(pool, 'admin', 'first-password-1'));
  assert.strictEqual(await bootstrap(pool, {}), null);
  await assert.rejects(bootstrap(pool, { ADMIN_USERNAME: 'b', ADMIN_PASSWORD: 'short' }), /10 characters/);
});

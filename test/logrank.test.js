const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { approve } = require('../packages/core/capability/permission');
const { execute } = require('../packages/core/capability/execute');
const { sandboxRunner: runner } = require('../packages/core/runtime/sandbox');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { checkedCapability } = require('./helpers/capability');
const manifest = require('../capabilities/logrank/manifest.json');
const fixtures = require('../capabilities/logrank/fixtures.json');

const root = path.join(__dirname, '..');

test('log-rank runs end to end: register, gates, approve, execute in the sandbox', async (t) => {
  const pool = await freshDb(t);
  const { id: userId } = await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' });
  const id = await checkedCapability(pool, root, manifest, { userId, runner });
  await approve(pool, id, { userId, scope: { data: 'none', network: [] } });
  const res = await execute(pool, { capabilityId: manifest.capability_id, version: '1.0.0',
    inputs: fixtures[0].inputs, scope: { snapshot: 'synthetic-fixture' }, userId, root, runner });
  assert.strictEqual(res.status, 'ok', res.error);
  // Checked separately with an independent calculation when the fixture was made.
  assert.ok(Math.abs(res.outputs.test.chiSquare - fixtures[0].expected.test.chiSquare) < 1e-12);
  assert.strictEqual(fixtures[1].expected.test, null);
});

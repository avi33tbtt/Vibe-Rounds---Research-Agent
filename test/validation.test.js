const test = require('node:test');
const assert = require('node:assert');
const registry = require('../packages/core/capability/registry');
const { runStaticGates } = require('../packages/core/capability/gates');
const { runValidationGate } = require('../packages/core/capability/validation');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { demoPackage } = require('./helpers/capability');

test('fixtures must pass, deterministically, before a capability is checked', async (t) => {
  const pool = await freshDb(t);
  const { id: userId } = await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' });
  const { root, manifest } = demoPackage(t);
  const { id } = await registry.index(pool, manifest);
  await assert.rejects(registry.setStatus(pool, id, 'checked'), /gates have not all passed/);
  await runStaticGates(pool, id, { root });
  let calls = 0; // a stand-in runner; the sandbox is tested in runtime.test.js
  const drifting = () => ({ double: 4 + calls++ });
  const bad = await runValidationGate(pool, id, { root, userId, runner: drifting });
  assert.match(bad.errors[0], /not deterministic/);
  assert.strictEqual((await registry.describe(pool, id)).status, 'discovered');
  const wrong = await runValidationGate(pool, id, { root, userId, runner: () => ({ double: 5 }) });
  assert.match(wrong.errors[0], /unexpected output/);
  assert.ok((await runValidationGate(pool, id, { root, userId, runner: () => ({ double: 4 }) })).passed);
  assert.strictEqual((await registry.describe(pool, id)).status, 'checked');
});

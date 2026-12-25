const test = require('node:test');
const assert = require('node:assert');
const registry = require('../packages/core/capability/registry');
const example = require('./fixtures/manifest-example.json');
const { freshDb } = require('./helpers/db');

test('index, describe, versions and status', async (t) => {
  const pool = await freshDb(t);
  const a = await registry.index(pool, example);
  assert.strictEqual(a.status, 'discovered');
  assert.strictEqual((await registry.index(pool, example)).id, a.id);
  const b = await registry.index(pool, { ...example, integrity: { sha256: 'other' } });
  assert.strictEqual(b.status, 'discovered');
  assert.strictEqual((await registry.versions(pool, example.capability_id)).length, 2);
  assert.strictEqual((await registry.describe(pool, a.id)).manifest.name, example.name);
  await assert.rejects(registry.setStatus(pool, a.id, 'executable'), /illegal capability status/);
  await assert.rejects(pool.query("UPDATE capability SET manifest = '{}'"), /cannot be changed/);
  await assert.rejects(registry.index(pool, {}), /invalid manifest/);
});

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { approve } = require('../packages/core/capability/permission');
const { execute } = require('../packages/core/capability/execute');
const { sandboxRunner: runner } = require('../packages/core/runtime/sandbox');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { checkedCapability } = require('./helpers/capability');

const root = path.join(__dirname, '..');

for (const dir of ['case-patterns', 'small-cells']) {
  test(`${dir} runs end to end in the sandbox`, async (t) => {
    const pool = await freshDb(t);
    const { id: userId } = await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' });
    const manifest = require(`../capabilities/${dir}/manifest.json`);
    const [first] = require(`../capabilities/${dir}/fixtures.json`);
    await approve(pool, await checkedCapability(pool, root, manifest, { userId, runner }),
      { userId, scope: { data: manifest.permissions.data, network: [] } });
    const res = await execute(pool, { capabilityId: manifest.capability_id, version: '1.0.0', inputs: first.inputs,
      scope: { snapshot: 'synthetic-fixture' }, userId, root, runner });
    assert.strictEqual(res.status, 'ok', res.error);
    assert.deepStrictEqual(res.outputs, first.expected);
    assert.strictEqual(res.quality.patientLevel, dir === 'case-patterns');
    if (dir === 'small-cells') assert.deepStrictEqual(res.outputs.groups[1], { name: 'b', patients: '<5', records: null, dataPoints: null });
    else assert.ok(res.outputs.patterns.some((p) => p.kind === 'lab-trend'));
  });
}

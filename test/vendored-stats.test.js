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
const load = (dir, file) => require(`../capabilities/${dir}/${file}.json`);

for (const dir of ['survival', 'cox', 'logistic']) {
  test(`${dir} runs end to end in the sandbox and masks a small group`, async (t) => {
    const pool = await freshDb(t);
    const { id: userId } = await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' });
    const manifest = load(dir, 'manifest');
    const [full, small] = load(dir, 'fixtures');
    await approve(pool, await checkedCapability(pool, root, manifest, { userId, runner }), { userId, scope: { data: 'none', network: [] } });
    const run = (inputs) => execute(pool, { capabilityId: manifest.capability_id, version: '1.0.0',
      inputs, scope: { snapshot: 'synthetic-fixture' }, userId, root, runner });
    const a = await run(full.inputs);
    assert.strictEqual(a.status, 'ok', a.error);
    assert.deepStrictEqual(a.outputs, full.expected);
    const b = await run(small.inputs);
    assert.strictEqual(b.status, 'ok', b.error);
    if (dir === 'survival') assert.deepStrictEqual(b.outputs, { patients: null, points: [] });
    else assert.strictEqual(b.outputs.fit, null);
  });
}

const test = require('node:test');
const assert = require('node:assert');
const { execute } = require('../packages/core/capability/execute');
const { approve } = require('../packages/core/capability/permission');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { demoPackage, checkedCapability } = require('./helpers/capability');

test('contracts, limits and provenance', async (t) => {
  const pool = await freshDb(t);
  const { id: userId } = await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' });
  const { root, manifest } = demoPackage(t);
  const runner = () => ({ double: 4 });
  const id = await checkedCapability(pool, root, manifest, { userId, runner });
  const go = (extra) => execute(pool, { capabilityId: 'demo_double', version: '1.0.0', inputs: { n: 2 },
    scope: { snapshot: 'demo' }, userId, root, runner, ...extra });
  await assert.rejects(go(), /not approved/);
  await approve(pool, id, { userId, scope: { data: 'none', network: [] } });

  const ok = await go();
  assert.strictEqual(ok.status, 'ok');
  assert.strictEqual(ok.provenance.checksum, manifest.integrity.sha256);
  assert.match(ok.provenance.outputHash, /^[0-9a-f]{64}$/);
  await assert.rejects(go({ inputs: { n: 'two' } }), /must be number/);
  await assert.rejects(go({ scope: {} }), /snapshot/);
  await assert.rejects(go({ limits: { inputBytes: 2 } }), /too large/);
  assert.match((await go({ runner: () => ({ wrong: 1 }) })).error, /required/);
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM capability_execution')).rows[0].n, 2);
});

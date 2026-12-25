const test = require('node:test');
const assert = require('node:assert');
const registry = require('../packages/core/capability/registry');
const p = require('../packages/core/capability/permission');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { demoPackage, checkedCapability } = require('./helpers/capability');

test('unapproved or revoked capabilities cannot execute', async (t) => {
  const pool = await freshDb(t);
  const user = (username, role) => createUser(pool, { username, role, password: 'correct-horse-1' });
  const admin = (await user('admin', 'admin')).id;
  const reviewer = (await user('rev', 'reviewer')).id;
  const { root, manifest } = demoPackage(t);
  const id = await checkedCapability(pool, root, manifest, { userId: admin, runner: () => ({ double: 4 }) });
  const can = () => p.assertExecutable(pool, 'demo_double', '1.0.0');
  const scope = { data: 'none', network: [] };
  await assert.rejects(can(), /not approved/);
  await assert.rejects(registry.setStatus(pool, id, 'approved'), /not approved by an admin/);
  await assert.rejects(p.approve(pool, id, { userId: reviewer, scope }), /only an admin/);
  await assert.rejects(p.approve(pool, id, { userId: admin, scope: { data: 'read', network: [] } }), /scope/);
  await p.approve(pool, id, { userId: admin, scope });
  assert.strictEqual((await can()).status, 'executable');
  await p.revoke(pool, id, { userId: admin, reason: 'test' });
  await assert.rejects(can(), /not approved/);
});

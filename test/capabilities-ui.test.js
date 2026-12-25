const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');

test('an admin checks, approves and revokes; others only look', async (t) => {
  const { signIn } = await serve(t);
  const admin = await signIn('admin');
  const user = await signIn('researcher');
  assert.strictEqual((await user('/capabilities/check', {})).status, 403);
  const checked = (await admin('/capabilities/check', {})).body;
  assert.ok(checked.length >= 5 && checked.every((c) => c.passed), JSON.stringify(checked));
  let list = (await user('/capabilities')).body;
  assert.ok(list.every((c) => c.status === 'checked'));
  const cap = list.find((c) => c.capabilityId.includes('rank'));
  const scope = { data: cap.manifest.permissions.data, network: cap.manifest.permissions.network };
  assert.strictEqual((await user(`/capabilities/${cap.id}/approve`, { scope })).status, 403);
  assert.strictEqual((await admin(`/capabilities/${cap.id}/approve`, { scope: { data: 'all', network: [] } })).status, 400);
  assert.strictEqual((await admin(`/capabilities/${cap.id}/approve`, { scope })).status, 200);
  assert.strictEqual((await admin(`/capabilities/${cap.id}/revoke`, {})).status, 409);
  assert.strictEqual((await admin(`/capabilities/${cap.id}/revoke`, { reason: 'test' })).status, 200);
  list = (await user('/capabilities')).body;
  assert.strictEqual(list.find((c) => c.id === cap.id).status, 'revoked');

  const { load, html } = await loadWeb(t);
  const { Capability } = await load('screens/Capabilities.jsx');
  const waiting = { ...cap, status: 'checked' };
  assert.match(html(Capability, { cap: waiting, isAdmin: true }), /integrity: passed.*validation: passed.*Approve this scope/s);
  assert.doesNotMatch(html(Capability, { cap: waiting, isAdmin: false }), /Approve this scope/);
});

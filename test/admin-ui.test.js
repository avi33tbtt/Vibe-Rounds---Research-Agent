const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');

test('users, database status and audit log are for admins', async (t) => {
  const { signIn } = await serve(t);
  const admin = await signIn('admin');
  const user = await signIn('researcher');
  for (const p of ['/users', '/database', '/audit']) assert.strictEqual((await user(p)).status, 403, p);
  const made = await admin('/users', { username: 'new', password: 'long-enough-1', role: 'reviewer' });
  assert.strictEqual(made.status, 200);
  assert.strictEqual((await admin('/users', { username: 'new', password: 'long-enough-1', role: 'reviewer' })).status, 409);
  assert.match((await admin('/users', { username: 'x', password: 'short', role: 'reviewer' })).body.error, /10 characters/);
  const list = (await admin('/users')).body;
  assert.ok(!JSON.stringify(list).includes('password'));
  const me = list.find((u) => u.username === 'ui-admin');
  assert.strictEqual((await admin(`/users/${me.id}`, { disabled: true })).status, 400);
  const researcher = list.find((u) => u.username === 'ui-researcher');
  assert.strictEqual((await admin(`/users/${researcher.id}`, { disabled: true })).status, 200);
  assert.strictEqual((await user('/me')).status, 401);
  assert.deepStrictEqual((await admin('/database/initialise', {})).body.pending, []);
  const log = (await admin('/audit')).body;
  assert.ok(log.some((e) => e.username === 'ui-admin' && e.path === '/api/users'));

  const { load, html } = await loadWeb(t);
  const { UserTable } = await load('screens/Users.jsx');
  assert.doesNotMatch(html(UserTable, { users: [me], me: me.id }), /Disable/);
  const { Shell } = await load('App.jsx');
  const page = html(Shell, { user: { username: 'r', role: 'researcher' }, route: { page: 'audit', args: [] } });
  assert.match(page, /No such page/);
  assert.doesNotMatch(page, /Audit log/);
});

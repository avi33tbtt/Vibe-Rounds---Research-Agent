const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../apps/api/app');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');

async function start(t) {
  const pool = await freshDb(t);
  await createUser(pool, { username: 'admin', password: 'correct-horse-1', role: 'admin' });
  await createUser(pool, { username: 'res', password: 'correct-horse-2', role: 'researcher' });
  const server = createApp({ pool }).listen(0);
  t.after(() => server.close());
  const call = (path, { method = 'GET', cookie, body } = {}) => fetch(
    `http://127.0.0.1:${server.address().port}${path}`,
    { method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: body && JSON.stringify(body) });
  const signIn = async (username, password) => {
    const res = await call('/api/login', { method: 'POST', body: { username, password } });
    return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0] };
  };
  return { pool, call, signIn };
}

test('login, roles, logout', async (t) => {
  const { call, signIn } = await start(t);
  assert.strictEqual((await call('/api/me')).status, 401);
  assert.strictEqual((await signIn('res', 'wrong-password')).status, 401);
  const res = await signIn('res', 'correct-horse-2');
  assert.strictEqual((await call('/api/me', { cookie: res.cookie })).status, 200);
  assert.strictEqual((await call('/api/audit', { cookie: res.cookie })).status, 403);
  const admin = await signIn('admin', 'correct-horse-1');
  assert.strictEqual((await call('/api/audit', { cookie: admin.cookie })).status, 200);
  await call('/api/logout', { method: 'POST', cookie: res.cookie });
  assert.strictEqual((await call('/api/me', { cookie: res.cookie })).status, 401);
});

test('every request is audited, and the log cannot be changed', async (t) => {
  const { pool, call } = await start(t);
  await call('/health');
  await call('/no-such-route');
  const rows = (await pool.query('SELECT path FROM audit_log ORDER BY id')).rows;
  assert.deepStrictEqual(rows.map((r) => r.path), ['/health', '/no-such-route']);
  await assert.rejects(pool.query('DELETE FROM audit_log'), /append-only/);
  await assert.rejects(pool.query("UPDATE audit_log SET path = 'x'"), /append-only/);
});

test('repeated failures lock the username', async (t) => {
  const { signIn } = await start(t);
  for (let i = 0; i < 5; i++) await signIn('res', 'bad-password-x');
  assert.strictEqual((await signIn('res', 'correct-horse-2')).status, 429);
});

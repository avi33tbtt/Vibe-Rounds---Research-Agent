const test = require('node:test');
const assert = require('node:assert');
const { connect, fromEnv } = require('../connectors/base');
const { fakeApp } = require('./helpers/app');

test('signs in, signs in again after the session ends, and names the failure', async (t) => {
  const app = await fakeApp(t, {
    'GET /api/x': () => [200, { n: 1 }],
    'GET /api/slow': () => null,
    'GET /api/no': () => [403, { error: 'not allowed' }],
  });
  const c = connect('cohort', { ...app.options, timeoutMs: 200 });
  assert.deepStrictEqual(await c.request('GET', '/api/x'), { n: 1 });
  app.endSessions();
  assert.deepStrictEqual(await c.request('GET', '/api/x'), { n: 1 });
  await assert.rejects(c.request('GET', '/api/slow'), { code: 'timeout' });
  await assert.rejects(c.request('GET', '/api/no'), { code: 'http', status: 403 });

  const wrong = connect('cohort', { ...app.options, password: 'secret-that-must-not-show' });
  await assert.rejects(wrong.login(), (err) => err.code === 'auth' && !err.message.includes('secret'));
  const gone = connect('case', { ...app.options, baseUrl: 'http://127.0.0.1:1' });
  await assert.rejects(gone.login(), { code: 'unreachable' });
});

test('build identity follows what the app offers; settings are checked', async (t) => {
  let analytics = [{ id: 'a', version: '1' }];
  const app = await fakeApp(t, { 'GET /api/analytics/catalog': () => [200, { analytics }] });
  const c = connect('cohort', app.options);
  const first = await c.buildIdentity();
  assert.strictEqual(first.verified, false);
  analytics = [{ id: 'a', version: '2' }];
  assert.notStrictEqual((await c.buildIdentity()).fingerprint, first.fingerprint);
  assert.strictEqual((await connect('patterns', app.options).buildIdentity()).fingerprint, null);
  assert.throws(() => connect('cohort', { ...app.options, baseUrl: 'http://example.org' }), /https/);
  assert.throws(() => fromEnv('cohort', {}), /required/);
});

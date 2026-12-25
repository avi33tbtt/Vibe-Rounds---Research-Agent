const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { stubAsk, SECRET } = require('./helpers/model');

test('an admin saves, tests and switches off the model; the key never comes back', async (t) => {
  const { ask } = stubAsk(['OK']);
  const { signIn } = await serve(t, { ask, secret: SECRET });
  const admin = await signIn('admin');
  const user = await signIn('researcher');
  for (const p of ['/ai/settings', '/ai/test']) assert.strictEqual((await user(p, p.endsWith('test') ? {} : undefined)).status, 403);
  assert.strictEqual((await admin('/ai/settings')).body.enabled, false);
  assert.match((await admin('/ai/test', {})).body.error, /AI is off/);
  const saved = (await admin('/ai/settings', { enabled: true, provider: 'anthropic', model: 'some-model', apiKey: 'sk-abcdefgh-9876', maxCalls: 5 })).body;
  assert.strictEqual(saved.keyLast4, '9876');
  assert.ok(!JSON.stringify(saved).includes('sk-abcdefgh'));
  assert.deepStrictEqual((await admin('/ai/test', {})).body, { ok: true, model: 'some-model' });
  assert.strictEqual((await admin('/ai/settings', { enabled: false })).body.enabled, false);

  const { load, html } = await loadWeb(t);
  const { SettingsForm } = await load('screens/Settings.jsx');
  const page = html(SettingsForm, { saved });
  assert.match(page, /ends 9876/);
  assert.match(page, /Model calls per study/);
});
